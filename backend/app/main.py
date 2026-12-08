"""API do lava jato. Rode com:  uvicorn app.main:app --reload

São só 3 rotas:
  GET  /api/servicos                          -> lista os serviços e preços
  GET  /api/horarios?servico_id=1&dia=AAAA-MM-DD -> horários livres no dia
  POST /api/agendamentos                      -> cria um agendamento
Documentação automática em http://localhost:8000/docs
"""

from contextlib import asynccontextmanager
from datetime import date, timedelta

from fastapi import Depends, FastAPI, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import Base, engine, get_db
from .horarios import horarios_livres
from .models import Agendamento, Servico
from .schemas import AgendamentoIn, AgendamentoOut, ServicoOut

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
        cliente_telefone=dados.cliente_telefone,
        placa=dados.placa.upper().replace("-", ""),
        inicio=inicio,
        fim=inicio + timedelta(minutes=servico.duracao_minutos),
    )
    db.add(agendamento)
    db.commit()
    db.refresh(agendamento)
    return agendamento
