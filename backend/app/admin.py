"""Painel do administrador: agenda, financeiro, clientes e serviços.

Todas as rotas começam com /api/admin e só funcionam para quem está em telefones_admin()
(config.py). Para os outros, a API responde 403.

  GET    /api/admin/agenda?inicio=AAAA-MM-DD&dias=7   -> agendamentos com telefone, preço e status
  POST   /api/admin/agendamentos                      -> encaixe (cliente ligou ou chegou na hora)
  PUT    /api/admin/agendamentos/{id}                 -> altera dia, hora, serviço ou dados do cliente
  PATCH  /api/admin/agendamentos/{id}                 -> concluído (com pagamento), faltou ou volta a agendado
  DELETE /api/admin/agendamentos/{id}                 -> cancela
  GET    /api/admin/financeiro?inicio=...&fim=...     -> quanto entrou, quanto falta receber, por serviço...
  GET    /api/admin/clientes                          -> quem agenda, quantas vezes, quanto já gastou
  GET    /api/admin/clientes/{telefone}/agendamentos  -> agendamentos de um cliente (para alterar/remover)
  GET    /api/admin/servicos                          -> todos os serviços (até os desativados)
  POST   /api/admin/servicos                          -> serviço novo
  PUT    /api/admin/servicos/{id}                     -> muda preço, duração, descrição ou desativa
  DELETE /api/admin/servicos/{id}                     -> exclui (só se não tiver carro marcado nele)
  GET    /api/admin/cupons                            -> cupons de desconto, com quantas vezes foram usados
  POST   /api/admin/cupons                            -> cupom novo
  PUT    /api/admin/cupons/{id}                       -> muda ou desativa um cupom
  GET    /api/admin/dias                              -> dias de trabalho extra e folgas (de hoje em diante)
  PUT    /api/admin/dias/{AAAA-MM-DD}                 -> marca o dia: trabalho (com horário) ou folga
  DELETE /api/admin/dias/{AAAA-MM-DD}                 -> o dia volta ao horário normal da semana
"""

from collections import defaultdict
from datetime import date, datetime, time, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import cupons, historico, horarios
from .auth import admin_logado
from .config import telefones_admin
from .db import get_db
from .horarios import horarios_livres
from .models import Agendamento, Cliente, Cupom, DiaEspecial, Servico
from .schemas import FormaPagamento, Nome, Placa, ServicoOut, Telefone

rotas = APIRouter(prefix="/api/admin", dependencies=[Depends(admin_logado)])

Status = Literal["agendado", "concluido", "faltou"]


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
    preco_centavos: int  # já com o desconto do cupom
    desconto_centavos: int
    cupom_codigo: str | None
    status: Status
    forma_pagamento: FormaPagamento | None
    pagamento_previsto: FormaPagamento | None  # o que o cliente escolheu ao agendar
    tem_conta: bool
    criado_em: datetime | None  # rastro: quando foi agendado (hora de Brasília)
    origem: str | None          # app, site ou painel
    historico: list["Rastro"]   # tudo que aconteceu com o agendamento, do mais antigo ao mais novo  # False = agendado pelo administrador (encaixe)


class Rastro(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    quando: datetime
    texto: str


ItemAgenda.model_rebuild()  # ItemAgenda usa Rastro, que foi definido depois dele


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
    cupom: str | None = Field(default=None, max_length=30)
    pagamento: FormaPagamento | None = None


@rotas.post("/agendamentos", response_model=ItemAgenda, status_code=201)
def encaixar(dados: EncaixeIn, db: Session = Depends(get_db)):
    servico = db.get(Servico, dados.servico_id)
    if servico is None or servico.excluido:
        raise HTTPException(status_code=404, detail="Serviço não encontrado")
    inicio = dados.inicio.replace(tzinfo=None, second=0, microsecond=0)
    horarios.travar_agenda(db)
    if inicio not in horarios_livres(db, inicio.date(), servico):
        raise HTTPException(status_code=409, detail="Esse horário não está livre")
    cupom = cupons.validar(db, dados.cupom, dados.cliente_telefone) if dados.cupom else None
    desconto = cupons.calcular_desconto(cupom, servico.preco_centavos) if cupom else 0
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
        preco_centavos=servico.preco_centavos - desconto,
        desconto_centavos=desconto,
        cupom_codigo=cupom.codigo if cupom else None,
        pagamento_previsto=dados.pagamento,
        criado_em=horarios.agora(),
        origem="painel",
    )
    db.add(agendamento)
    db.flush()
    historico.registrar_criacao(db, agendamento)
    db.commit()
    db.refresh(agendamento)
    return _item(agendamento)


class AlterarIn(BaseModel):
    """Corrigir um agendamento: remarcar (dia/hora), trocar o serviço ou os dados do cliente."""

    servico_id: int
    inicio: datetime
    cliente_nome: Nome
    cliente_telefone: Telefone
    placa: Placa


@rotas.put("/agendamentos/{agendamento_id}", response_model=ItemAgenda)
def alterar(agendamento_id: int, dados: AlterarIn, db: Session = Depends(get_db)):
    a = _buscar(db, agendamento_id)
    servico = db.get(Servico, dados.servico_id)
    if servico is None:
        raise HTTPException(status_code=404, detail="Serviço não encontrado")
    inicio = dados.inicio.replace(tzinfo=None, second=0, microsecond=0)
    mudou_horario = inicio != a.inicio or servico.id != a.servico_id
    mudancas = []

    if mudou_horario:
        horarios.travar_agenda(db)
        # O próprio agendamento não conta como "ocupando" a vaga dele.
        if inicio not in horarios_livres(db, inicio.date(), servico, ignorar=a.id):
            raise HTTPException(status_code=409, detail="Esse horário já está ocupado. Escolha outro.")
        if inicio != a.inicio:
            mudancas.append(f"remarcado de {historico.quando(a.inicio)} para {historico.quando(inicio)}")
        if servico.id != a.servico_id:
            mudancas.append(f"serviço trocado de {a.servico.nome} para {servico.nome}")
            # Preço do serviço novo, com o mesmo cupom (se tiver).
            cupom = db.scalar(select(Cupom).where(Cupom.codigo == a.cupom_codigo)) if a.cupom_codigo else None
            desconto = cupons.calcular_desconto(cupom, servico.preco_centavos) if cupom else 0
            a.preco_centavos, a.desconto_centavos = servico.preco_centavos - desconto, desconto
        a.servico_id, a.servico, a.inicio = servico.id, servico, inicio
        a.fim = inicio + timedelta(minutes=servico.duracao_minutos)

    for campo, rotulo in (("cliente_nome", "nome"), ("cliente_telefone", "telefone"), ("placa", "placa")):
        novo = getattr(dados, campo)
        if novo != getattr(a, campo):
            mudancas.append(f"{rotulo} de {getattr(a, campo)} para {novo}")
            setattr(a, campo, novo)

    if mudancas:
        historico.registrar(db, a, "Alterado no painel: " + "; ".join(mudancas))
    db.commit()
    db.refresh(a)
    return _item(a)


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
    texto = {
        "concluido": f"Marcado como concluído (pagou com {NOMES_PAGAMENTO.get(dados.forma_pagamento or '', '?')})",
        "faltou": "Marcado como faltou",
        "agendado": "Voltou para agendado (desfeito)",
    }[dados.status]
    historico.registrar(db, agendamento, texto)
    db.commit()
    db.refresh(agendamento)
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
    descontos_centavos: int       # quanto os cupons descontaram nos concluídos
    por_servico: list[Linha]
    por_pagamento: list[Linha]
    por_dia: list[Linha]          # nome = "AAAA-MM-DD", só dias com movimento
    por_cupom: list[Linha]        # total = quanto cada cupom descontou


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
    por_cupom = defaultdict(list)
    for a in concluidos:
        if a.cupom_codigo:
            por_cupom[a.cupom_codigo].append(a.desconto_centavos)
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
        descontos_centavos=sum(a.desconto_centavos for a in concluidos),
        por_servico=_linhas(por_servico),
        por_pagamento=_linhas(por_pagamento),
        por_dia=sorted(_linhas(por_dia), key=lambda linha: linha.nome),
        por_cupom=_linhas(por_cupom),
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


@rotas.get("/clientes/{telefone}/agendamentos", response_model=list[ItemAgenda])
def agendamentos_do_cliente(telefone: str, db: Session = Depends(get_db)):
    """Agendamentos de um cliente (pelo telefone): os próximos primeiro, depois os antigos (do mais novo)."""
    agora = horarios.agora()
    lista = db.scalars(select(Agendamento).where(Agendamento.cliente_telefone == telefone)).all()
    proximos = sorted((a for a in lista if a.inicio >= agora), key=lambda a: a.inicio)
    antigos = sorted((a for a in lista if a.inicio < agora), key=lambda a: a.inicio, reverse=True)
    return [_item(a) for a in proximos + antigos]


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
    return db.scalars(select(Servico).where(~Servico.excluido).order_by(Servico.preco_centavos)).all()


@rotas.post("/servicos", response_model=ServicoAdmin, status_code=201)
def criar_servico(dados: ServicoIn, db: Session = Depends(get_db)):
    servico = Servico(**dados.model_dump())
    db.add(servico)
    db.commit()
    return servico


@rotas.put("/servicos/{servico_id}", response_model=ServicoAdmin)
def atualizar_servico(servico_id: int, dados: ServicoIn, db: Session = Depends(get_db)):
    servico = db.get(Servico, servico_id)
    if servico is None or servico.excluido:
        raise HTTPException(status_code=404, detail="Serviço não encontrado")
    for campo, valor in dados.model_dump().items():
        setattr(servico, campo, valor)
    db.commit()
    return servico


@rotas.delete("/servicos/{servico_id}", status_code=204)
def excluir_servico(servico_id: int, db: Session = Depends(get_db)):
    """Exclui um serviço. Não deixa se ainda tiver carro marcado nele (altere ou cancele antes).
    Ele some do Painel, do app e do site, mas a linha fica no banco: os agendamentos antigos e o
    financeiro continuam com o nome e o preço da época, e a API não recria os serviços iniciais
    (preparar_banco.py só cria quando a tabela está vazia)."""
    servico = db.get(Servico, servico_id)
    if servico is None or servico.excluido:
        raise HTTPException(status_code=404, detail="Serviço não encontrado")
    marcados = db.scalars(
        select(Agendamento).where(
            Agendamento.servico_id == servico_id,
            Agendamento.status == "agendado",
            Agendamento.inicio >= horarios.agora(),
        )
    ).all()
    if marcados:
        n = len(marcados)
        raise HTTPException(
            status_code=409,
            detail=f"Esse serviço tem {n} agendamento{'s' if n > 1 else ''} marcado{'s' if n > 1 else ''}. "
                   "Altere ou cancele na Agenda antes de excluir.",
        )
    servico.excluido, servico.ativo = True, False
    db.commit()


# ---------------------------------------------------------------------------
# Cupons de desconto (regras em cupons.py)
# ---------------------------------------------------------------------------
class CupomIn(BaseModel):
    codigo: str = Field(min_length=3, max_length=30)
    tipo: Literal["porcentagem", "valor"]
    valor: int = Field(gt=0)  # porcentagem: 1 a 100. valor: em centavos
    validade: date | None = None
    limite_usos: int | None = Field(default=None, gt=0)
    uma_vez_por_cliente: bool = True
    ativo: bool = True


class CupomAdmin(CupomIn):
    model_config = ConfigDict(from_attributes=True)

    id: int
    descricao: str
    usos: int


def _cupom_admin(db: Session, c: Cupom) -> CupomAdmin:
    return CupomAdmin.model_validate({
        **{campo: getattr(c, campo) for campo in CupomIn.model_fields},
        "id": c.id, "descricao": cupons.descricao(c), "usos": cupons.usos(db, c.codigo),
    })


def _conferir_cupom(dados: CupomIn, db: Session, cupom_id: int | None = None) -> CupomIn:
    codigo = cupons.limpar_codigo(dados.codigo)
    if len(codigo) < 3:
        raise HTTPException(status_code=422, detail="O código precisa de pelo menos 3 letras ou números.")
    if dados.tipo == "porcentagem" and dados.valor > 100:
        raise HTTPException(status_code=422, detail="A porcentagem vai de 1 a 100.")
    outro = db.scalar(select(Cupom.id).where(Cupom.codigo == codigo))
    if outro is not None and outro != cupom_id:
        raise HTTPException(status_code=409, detail="Já existe um cupom com esse código.")
    return dados.model_copy(update={"codigo": codigo})


@rotas.get("/cupons", response_model=list[CupomAdmin])
def listar_cupons(db: Session = Depends(get_db)):
    lista = db.scalars(select(Cupom).order_by(Cupom.ativo.desc(), Cupom.criado_em.desc()))
    return [_cupom_admin(db, c) for c in lista]


@rotas.post("/cupons", response_model=CupomAdmin, status_code=201)
def criar_cupom(dados: CupomIn, db: Session = Depends(get_db)):
    cupom = Cupom(**_conferir_cupom(dados, db).model_dump())
    db.add(cupom)
    db.commit()
    return _cupom_admin(db, cupom)


@rotas.put("/cupons/{cupom_id}", response_model=CupomAdmin)
def atualizar_cupom(cupom_id: int, dados: CupomIn, db: Session = Depends(get_db)):
    cupom = db.get(Cupom, cupom_id)
    if cupom is None:
        raise HTTPException(status_code=404, detail="Cupom não encontrado")
    novo = _conferir_cupom(dados, db, cupom_id)
    if novo.codigo != cupom.codigo and cupons.usos(db, cupom.codigo):
        raise HTTPException(status_code=409, detail="Esse cupom já foi usado: o código não pode mudar. Crie outro.")
    for campo, valor in novo.model_dump().items():
        setattr(cupom, campo, valor)
    db.commit()
    return _cupom_admin(db, cupom)



# ---------------------------------------------------------------------------
# Dias de trabalho extra e folgas (a regra que usa isso fica em horarios.expediente)
# ---------------------------------------------------------------------------
class DiaIn(BaseModel):
    """Sem abre e fecha = folga (fechado o dia todo)."""

    abre: time | None = None
    fecha: time | None = None

    @model_validator(mode="after")
    def conferir(self):
        if (self.abre is None) != (self.fecha is None):
            raise ValueError("Informe o horário de abrir e o de fechar.")
        if self.abre and self.fecha and self.fecha <= self.abre:
            raise ValueError("O horário de fechar precisa ser depois do de abrir.")
        return self


class DiaOut(DiaIn):
    model_config = ConfigDict(from_attributes=True)

    dia: date
    normal: str  # horário normal da semana nesse dia, ex.: "7h às 16h" ou "fechado"


def _dia_out(d: DiaEspecial) -> DiaOut:
    normal = horarios.HORARIO_POR_DIA.get(d.dia.weekday())
    texto = f"{horarios.texto_hora(normal[0])} às {horarios.texto_hora(normal[1])}" if normal else "fechado"
    return DiaOut(dia=d.dia, abre=d.abre, fecha=d.fecha, normal=texto)


def _conferir_agendados(db: Session, dia: date, horario: tuple[time, time] | None) -> None:
    """Não deixa fechar (ou encurtar) um dia que já tem carro marcado fora do horário novo."""
    de, ate = datetime.combine(dia, time.min), datetime.combine(dia + timedelta(days=1), time.min)
    marcados = db.scalars(select(Agendamento).where(
        Agendamento.inicio >= de, Agendamento.inicio < ate, Agendamento.status == "agendado",
    )).all()
    fora = [
        a for a in marcados
        if horario is None or a.inicio < datetime.combine(dia, horario[0]) or a.fim > datetime.combine(dia, horario[1])
    ]
    if fora:
        n = len(fora)
        raise HTTPException(
            status_code=409,
            detail=f"Esse dia tem {n} agendamento{'s' if n > 1 else ''} fora desse horário. "
                   "Altere ou cancele na Agenda antes.",
        )


@rotas.get("/dias", response_model=list[DiaOut])
def listar_dias(db: Session = Depends(get_db)):
    hoje = horarios.agora().date()
    lista = db.scalars(select(DiaEspecial).where(DiaEspecial.dia >= hoje).order_by(DiaEspecial.dia))
    return [_dia_out(d) for d in lista]


@rotas.put("/dias/{dia}", response_model=DiaOut)
def marcar_dia(dia: date, dados: DiaIn, db: Session = Depends(get_db)):
    if dia < horarios.agora().date():
        raise HTTPException(status_code=422, detail="Esse dia já passou.")
    horarios.travar_agenda(db)  # ninguém agenda nesse dia enquanto o horário muda
    _conferir_agendados(db, dia, (dados.abre, dados.fecha) if dados.abre and dados.fecha else None)
    especial = db.scalar(select(DiaEspecial).where(DiaEspecial.dia == dia)) or DiaEspecial(dia=dia)
    especial.abre, especial.fecha = dados.abre, dados.fecha
    db.add(especial)
    db.commit()
    return _dia_out(especial)


@rotas.delete("/dias/{dia}", status_code=204)
def desmarcar_dia(dia: date, db: Session = Depends(get_db)):
    especial = db.scalar(select(DiaEspecial).where(DiaEspecial.dia == dia))
    if especial is None:
        raise HTTPException(status_code=404, detail="Esse dia não estava marcado.")
    horarios.travar_agenda(db)
    _conferir_agendados(db, dia, horarios.HORARIO_POR_DIA.get(dia.weekday()))
    db.delete(especial)
    db.commit()
