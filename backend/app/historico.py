"""Rastro dos agendamentos: cada mudança vira uma linha com data e hora (de Brasília)."""

from datetime import datetime

from sqlalchemy.orm import Session

from . import horarios
from .models import Agendamento, Historico

DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"]
ORIGENS = {"app": "pelo app", "site": "pelo site", "painel": "pelo painel (encaixe)"}


def quando(d: datetime) -> str:
    """datetime -> 'sex 11/12 18:30'"""
    return f"{DIAS[d.weekday()]} {d:%d/%m %H:%M}"


def registrar(db: Session, agendamento: Agendamento, texto: str) -> None:
    db.add(Historico(agendamento_id=agendamento.id, quando=horarios.agora(), texto=texto[:300]))


def registrar_criacao(db: Session, agendamento: Agendamento) -> None:
    """Chame depois de db.flush() (para o agendamento já ter id)."""
    origem = ORIGENS.get(agendamento.origem or "", "pelo cliente")
    registrar(db, agendamento, f"Agendado {origem} para {quando(agendamento.inicio)}")
