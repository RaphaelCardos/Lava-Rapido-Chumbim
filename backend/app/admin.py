"""Painel do administrador: agenda, financeiro, clientes e serviços.

Todas as rotas começam com /api/admin e só funcionam para quem está em telefones_admin()
(config.py). Para os outros, a API responde 403.

  GET    /api/admin/agenda?inicio=AAAA-MM-DD&dias=7   -> agendamentos com telefone, preço e status
  POST   /api/admin/agendamentos                      -> encaixe (cliente ligou ou chegou na hora)
  PATCH  /api/admin/agendamentos/{id}                 -> concluído (com pagamento), faltou ou volta a agendado
  DELETE /api/admin/agendamentos/{id}                 -> cancela
  GET    /api/admin/financeiro?inicio=...&fim=...     -> quanto entrou, quanto falta receber, por serviço...
  GET    /api/admin/clientes                          -> quem agenda, quantas vezes, quanto já gastou
  GET    /api/admin/servicos                          -> todos os serviços (até os desativados)
  POST   /api/admin/servicos                          -> serviço novo
  PUT    /api/admin/servicos/{id}                     -> muda preço, duração, descrição ou desativa
"""

from collections import defaultdict
from datetime import date, datetime, time, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import horarios
from .auth import admin_logado
from .config import telefones_admin
from .db import get_db
from .horarios import horarios_livres
from .models import Agendamento, Cliente, Servico
from .schemas import Nome, Placa, ServicoOut, Telefone

rotas = APIRouter(prefix="/api/admin", dependencies=[Depends(admin_logado)])

Status = Literal["agendado", "concluido", "faltou"]
FormaPagamento = Literal["dinheiro", "pix", "cartao"]


# ---------------------------------------------------------------------------
# Agenda
# ---------------------------------------------------------------------------
class ItemAgenda(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    servico: ServicoOut
    cliente_nome: str
    cliente_telefone: str
    placa: str
    inicio: datetime
    fim: datetime
    preco_centavos: int
    status: Status
    forma_pagamento: FormaPagamento | None
    tem_conta: bool  # False = agendado pelo administrador (encaixe)


def _item(a: Agendamento) -> ItemAgenda:
    return ItemAgenda.model_validate(a)


@rotas.get("/agenda", response_model=list[ItemAgenda])
def agenda(inicio: date, dias: int = Query(default=7, ge=1, le=62), db: Session = Depends(get_db)):
    de = datetime.combine(inicio, time.min)
    ate = de + timedelta(days=dias)
    lista = db.scalars(
        select(Agendamento).where(Agendamento.inicio >= de, Agendamento.inicio < ate).order_by(Agendamento.inicio)
    )
    return [_item(a) for a in lista]


class EncaixeIn(BaseModel):
    servico_id: int
    inicio: datetime
    cliente_nome: Nome
    cliente_telefone: Telefone
    placa: Placa


@rotas.post("/agendamentos", response_model=ItemAgenda, status_code=201)
def encaixar(dados: EncaixeIn, db: Session = Depends(get_db)):
    servico = db.get(Servico, dados.servico_id)
    if servico is None:
        raise HTTPException(status_code=404, detail="Serviço não encontrado")
    inicio = dados.inicio.replace(tzinfo=None, second=0, microsecond=0)
    if inicio not in horarios_livres(db, inicio.date(), servico):
        raise HTTPException(status_code=409, detail="Esse horário não está livre")
    # Se o telefone já tem conta, liga o agendamento a ela (aparece no app do cliente).
    cliente = db.scalar(select(Cliente).where(Cliente.telefone == dados.cliente_telefone))
    agendamento = Agendamento(
        servico_id=servico.id,
        cliente_id=cliente.id if cliente else None,
        cliente_nome=dados.cliente_nome,
        cliente_telefone=dados.cliente_telefone,
        placa=dados.placa,
        inicio=inicio,
        fim=inicio + timedelta(minutes=servico.duracao_minutos),
        preco_centavos=servico.preco_centavos,
    )
    db.add(agendamento)
    db.commit()
    db.refresh(agendamento)
    return _item(agendamento)


class MudarStatusIn(BaseModel):
    status: Status
    forma_pagamento: FormaPagamento | None = None


def _buscar(db: Session, agendamento_id: int) -> Agendamento:
    agendamento = db.get(Agendamento, agendamento_id)
    if agendamento is None:
        raise HTTPException(status_code=404, detail="Agendamento não encontrado")
    return agendamento


@rotas.patch("/agendamentos/{agendamento_id}", response_model=ItemAgenda)
def mudar_status(agendamento_id: int, dados: MudarStatusIn, db: Session = Depends(get_db)):
    agendamento = _buscar(db, agendamento_id)
    if dados.status == "concluido" and dados.forma_pagamento is None:
        raise HTTPException(status_code=422, detail="Escolha como o cliente pagou.")
    agendamento.status = dados.status
    agendamento.forma_pagamento = dados.forma_pagamento if dados.status == "concluido" else None
    db.commit()
    return _item(agendamento)


@rotas.delete("/agendamentos/{agendamento_id}", status_code=204)
def cancelar(agendamento_id: int, db: Session = Depends(get_db)):
    db.delete(_buscar(db, agendamento_id))
    db.commit()


# ---------------------------------------------------------------------------
# Financeiro
# ---------------------------------------------------------------------------
class Linha(BaseModel):
    nome: str
    quantidade: int
    total_centavos: int


class Financeiro(BaseModel):
    recebido_centavos: int        # concluídos (o dinheiro que entrou)
    a_receber_centavos: int       # ainda agendados, daqui para frente
    atendimentos: int             # quantos concluídos
    ticket_medio_centavos: int    # recebido / atendimentos
    faltas: int
    perdido_centavos: int         # quanto as faltas deixaram de render
    sem_baixa: int                # já passaram e ninguém marcou "concluído" nem "faltou"
    por_servico: list[Linha]
    por_pagamento: list[Linha]
    por_dia: list[Linha]          # nome = "AAAA-MM-DD", só dias com movimento


NOMES_PAGAMENTO = {"dinheiro": "Dinheiro", "pix": "Pix", "cartao": "Cartão"}


def _linhas(grupos: dict[str, list[int]]) -> list[Linha]:
    return sorted(
        (Linha(nome=nome, quantidade=len(valores), total_centavos=sum(valores)) for nome, valores in grupos.items()),
        key=lambda linha: -linha.total_centavos,
    )


@rotas.get("/financeiro", response_model=Financeiro)
def financeiro(inicio: date, fim: date, db: Session = Depends(get_db)):
    """Período de inicio até fim (os dois dias entram)."""
    if fim < inicio:
        raise HTTPException(status_code=422, detail="A data final é antes da inicial.")
    lista = list(db.scalars(select(Agendamento).where(
        Agendamento.inicio >= datetime.combine(inicio, time.min),
        Agendamento.inicio < datetime.combine(fim + timedelta(days=1), time.min),
    )))
    agora = horarios.agora()
    concluidos = [a for a in lista if a.status == "concluido"]
    faltas = [a for a in lista if a.status == "faltou"]
    agendados = [a for a in lista if a.status == "agendado"]
    recebido = sum(a.preco_centavos for a in concluidos)

    por_servico, por_pagamento, por_dia = defaultdict(list), defaultdict(list), defaultdict(list)
    for a in concluidos:
        por_servico[a.servico.nome].append(a.preco_centavos)
        por_pagamento[NOMES_PAGAMENTO.get(a.forma_pagamento or "", "Não informado")].append(a.preco_centavos)
        por_dia[a.inicio.date().isoformat()].append(a.preco_centavos)

    return Financeiro(
        recebido_centavos=recebido,
        a_receber_centavos=sum(a.preco_centavos for a in agendados if a.inicio >= agora),
        atendimentos=len(concluidos),
        ticket_medio_centavos=recebido // len(concluidos) if concluidos else 0,
        faltas=len(faltas),
        perdido_centavos=sum(a.preco_centavos for a in faltas),
        sem_baixa=sum(1 for a in agendados if a.inicio < agora),
        por_servico=_linhas(por_servico),
        por_pagamento=_linhas(por_pagamento),
        por_dia=sorted(_linhas(por_dia), key=lambda linha: linha.nome),
    )


# ---------------------------------------------------------------------------
# Clientes
# ---------------------------------------------------------------------------
class ClienteResumo(BaseModel):
    nome: str
    telefone: str
    placa: str
    tem_conta: bool
    agendamentos: int
    concluidos: int
    faltas: int
    gasto_centavos: int
    ultima_visita: datetime | None   # último concluído
    proximo: datetime | None         # próximo agendado


@rotas.get("/clientes", response_model=list[ClienteResumo])
def clientes(db: Session = Depends(get_db)):
    """Todo mundo que tem conta ou já agendou, agrupado pelo telefone. Quem mais gastou vem primeiro."""
    agora = horarios.agora()
    resumo: dict[str, dict] = {}
    admins = telefones_admin()
    for c in db.scalars(select(Cliente)):
        if c.telefone in admins:  # o dono não aparece como cliente
            continue
        resumo[c.telefone] = {"nome": c.nome, "telefone": c.telefone, "placa": c.placa, "tem_conta": True}
    for a in db.scalars(select(Agendamento).order_by(Agendamento.inicio)):
        r = resumo.setdefault(a.cliente_telefone, {
            "nome": a.cliente_nome, "telefone": a.cliente_telefone, "placa": a.placa, "tem_conta": False,
        })
        r["agendamentos"] = r.get("agendamentos", 0) + 1
        if a.status == "concluido":
            r["concluidos"] = r.get("concluidos", 0) + 1
            r["gasto_centavos"] = r.get("gasto_centavos", 0) + a.preco_centavos
            r["ultima_visita"] = a.inicio
        elif a.status == "faltou":
            r["faltas"] = r.get("faltas", 0) + 1
        elif a.inicio >= agora and r.get("proximo") is None:
            r["proximo"] = a.inicio
    lista = [
        ClienteResumo(**{"agendamentos": 0, "concluidos": 0, "faltas": 0, "gasto_centavos": 0,
                         "ultima_visita": None, "proximo": None, **r})
        for r in resumo.values()
    ]
    return sorted(lista, key=lambda c: (-c.gasto_centavos, -c.agendamentos, c.nome.lower()))


# ---------------------------------------------------------------------------
# Serviços
# ---------------------------------------------------------------------------
class ServicoAdmin(ServicoOut):
    ativo: bool


class ServicoIn(BaseModel):
    nome: Nome
    preco_centavos: int = Field(ge=0)
    duracao_minutos: int = Field(ge=10, le=480)
    descricao: str = Field(default="", max_length=200)
    icone: str = Field(default="car-outline", max_length=40)
    ativo: bool = True


@rotas.get("/servicos", response_model=list[ServicoAdmin])
def todos_os_servicos(db: Session = Depends(get_db)):
    return db.scalars(select(Servico).order_by(Servico.preco_centavos)).all()


@rotas.post("/servicos", response_model=ServicoAdmin, status_code=201)
def criar_servico(dados: ServicoIn, db: Session = Depends(get_db)):
    servico = Servico(**dados.model_dump())
    db.add(servico)
    db.commit()
    return servico


@rotas.put("/servicos/{servico_id}", response_model=ServicoAdmin)
def atualizar_servico(servico_id: int, dados: ServicoIn, db: Session = Depends(get_db)):
    servico = db.get(Servico, servico_id)
    if servico is None:
        raise HTTPException(status_code=404, detail="Serviço não encontrado")
    for campo, valor in dados.model_dump().items():
        setattr(servico, campo, valor)
    db.commit()
    return servico
