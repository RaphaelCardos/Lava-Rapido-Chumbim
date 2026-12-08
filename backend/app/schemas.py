"""Formatos de entrada e saída da API (validação feita pelo Pydantic)."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class ServicoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)  # permite criar a partir de um model do SQLAlchemy

    id: int
    nome: str
    preco_centavos: int
    duracao_minutos: int


class DiaDisponivel(BaseModel):
    dia: date
    livres: int  # quantos horários ainda dá para agendar nesse dia


class AgendamentoIn(BaseModel):
    """O que o cliente envia para agendar."""

    servico_id: int
    inicio: datetime
    cliente_nome: str = Field(min_length=2, max_length=100)
    cliente_telefone: str = Field(min_length=8, max_length=20)
    placa: str = Field(min_length=7, max_length=8)


class AgendamentoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    servico: ServicoOut
    cliente_nome: str
    placa: str
    inicio: datetime
    fim: datetime
