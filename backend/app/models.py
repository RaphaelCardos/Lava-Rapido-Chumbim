"""Tabelas do banco. Cada classe vira uma tabela no PostgreSQL."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class Servico(Base):
    __tablename__ = "servicos"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(100))
    preco_centavos: Mapped[int]          # guardamos dinheiro em centavos para evitar erro de arredondamento
    duracao_minutos: Mapped[int]


class Agendamento(Base):
    __tablename__ = "agendamentos"

    id: Mapped[int] = mapped_column(primary_key=True)
    servico_id: Mapped[int] = mapped_column(ForeignKey("servicos.id"))
    cliente_nome: Mapped[str] = mapped_column(String(100))
    cliente_telefone: Mapped[str] = mapped_column(String(20))
    placa: Mapped[str] = mapped_column(String(10))
    inicio: Mapped[datetime] = mapped_column(DateTime, index=True)
    fim: Mapped[datetime] = mapped_column(DateTime, index=True)

    servico: Mapped[Servico] = relationship()
