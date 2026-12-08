"""API do lava jato. Rode com:  uvicorn app.main:app --reload

Rotas:
  GET    /api/servicos                                      -> lista os serviços e preços
  GET    /api/horarios?servico_id=1&dia=AAAA-MM-DD          -> horários livres no dia
  GET    /api/disponibilidade?servico_id=1&inicio=AAAA-MM-DD -> quantos horários livres por dia
  POST   /api/agendamentos                                  -> cria um agendamento
  GET    /api/agendamentos?telefone=11987654321             -> próximos agendamentos do cliente
  DELETE /api/agendamentos/{id}?telefone=11987654321        -> cancela um agendamento
Documentação automática em http://localhost:8000/docs
"""

import re
from contextlib import asynccontextmanager
from datetime import date, timedelta

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import horarios
from .db import Base, engine, get_db
from .horarios import horarios_livres
from .models import Agendamento, Servico
from .schemas import AgendamentoIn, AgendamentoOut, DiaDisponivel, ServicoOut


def agora():
    # Passa pelo módulo para os testes conseguirem "congelar" o relógio.
    return horarios.agora()

# (nome, preço em centavos, duração em minutos)
SERVICOS_INICIAIS = [
    ("Lavagem simples", 4000, 30),
    ("Lavagem completa", 7000, 60),
    ("Completa + cera", 10000, 90),
]


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Ao iniciar: cria as tabelas (se não existirem) e cadastra serviços de exemplo.
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        if db.scalar(select(Servico.id).limit(1)) is None:
            for nome, preco, duracao in SERVICOS_INICIAIS:
                db.add(Servico(nome=nome, preco_centavos=preco, duracao_minutos=duracao))
            db.commit()
    yield


app = FastAPI(title="Lava Jato", lifespan=lifespan)

# O app no celular chama a API direto (não precisa de CORS), mas a versão web do
# Expo (`npm run web`, porta 8081) roda no navegador, que exige essa liberação.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8081", "http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/servicos", response_model=list[ServicoOut])
def listar_servicos(db: Session = Depends(get_db)):
    return db.scalars(select(Servico).order_by(Servico.preco_centavos)).all()


def buscar_servico(db: Session, servico_id: int) -> Servico:
    servico = db.get(Servico, servico_id)
    if servico is None:
        raise HTTPException(status_code=404, detail="Serviço não encontrado")
    return servico


@app.get("/api/horarios")
def listar_horarios(servico_id: int, dia: date, db: Session = Depends(get_db)) -> list[str]:
    servico = buscar_servico(db, servico_id)
    return [h.isoformat() for h in horarios_livres(db, dia, servico)]


@app.get("/api/disponibilidade", response_model=list[DiaDisponivel])
def listar_disponibilidade(
    servico_id: int,
    inicio: date,
    dias: int = Query(default=14, ge=1, le=31),
    db: Session = Depends(get_db),
):
    """Quantos horários livres tem cada dia. O app usa isso para apagar os dias lotados."""
    servico = buscar_servico(db, servico_id)
    resultado = []
    for i in range(dias):
        dia = inicio + timedelta(days=i)
        resultado.append(DiaDisponivel(dia=dia, livres=len(horarios_livres(db, dia, servico))))
    return resultado


def so_digitos(telefone: str) -> str:
    """'(11) 98765-4321' -> '11987654321'. Assim o mesmo número sempre bate na busca."""
    return re.sub(r"\D", "", telefone)


@app.get("/api/agendamentos", response_model=list[AgendamentoOut])
def meus_agendamentos(telefone: str, db: Session = Depends(get_db)):
    """Próximos agendamentos de um cliente, buscados pelo telefone."""
    return db.scalars(
        select(Agendamento)
        .where(Agendamento.cliente_telefone == so_digitos(telefone), Agendamento.fim > agora())
        .order_by(Agendamento.inicio)
    ).all()


@app.delete("/api/agendamentos/{agendamento_id}", status_code=204)
def cancelar_agendamento(agendamento_id: int, telefone: str, db: Session = Depends(get_db)):
    agendamento = db.get(Agendamento, agendamento_id)
    # Só cancela quem sabe o telefone usado no agendamento (senão qualquer um apagaria pelo id).
    if agendamento is None or agendamento.cliente_telefone != so_digitos(telefone):
        raise HTTPException(status_code=404, detail="Agendamento não encontrado")
    if agendamento.inicio <= agora():
        raise HTTPException(status_code=409, detail="Esse agendamento já começou")
    db.delete(agendamento)
    db.commit()


@app.post("/api/agendamentos", response_model=AgendamentoOut, status_code=201)
def criar_agendamento(dados: AgendamentoIn, db: Session = Depends(get_db)):
    servico = buscar_servico(db, dados.servico_id)
    inicio = dados.inicio.replace(tzinfo=None, second=0, microsecond=0)

    # Nunca confie no frontend: confere de novo se o horário ainda está livre.
    if inicio not in horarios_livres(db, inicio.date(), servico):
        raise HTTPException(status_code=409, detail="Esse horário não está mais disponível")

    agendamento = Agendamento(
        servico_id=servico.id,
        cliente_nome=dados.cliente_nome,
        cliente_telefone=so_digitos(dados.cliente_telefone),
        placa=dados.placa.upper().replace("-", ""),
        inicio=inicio,
        fim=inicio + timedelta(minutes=servico.duracao_minutos),
    )
    db.add(agendamento)
    db.commit()
    db.refresh(agendamento)
    return agendamento
