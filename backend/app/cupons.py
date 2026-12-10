"""Cupons de desconto: as regras para saber se um cupom vale e quanto ele desconta.

Um cupom vale quando:
- existe e está ativo;
- não passou da validade (se tiver);
- não esgotou o limite de usos (se tiver);
- o cliente ainda não usou (se for "uma vez por cliente").
Quem agenda e depois cancela "devolve" o uso (o agendamento é apagado).
"""

import re

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import horarios
from .models import Agendamento, Cupom


def limpar_codigo(codigo: str) -> str:
    """' bem vindo-10 ' -> 'BEMVINDO10' (só letras e números, maiúsculas)."""
    return re.sub(r"[^A-Z0-9]", "", codigo.upper())


def _reais(centavos: int) -> str:
    return f"R$ {centavos / 100:.2f}".replace(".", ",")


def descricao(cupom: Cupom) -> str:
    if cupom.tipo == "porcentagem":
        return f"{cupom.valor}% de desconto"
    return f"{_reais(cupom.valor)} de desconto"


def calcular_desconto(cupom: Cupom, preco_centavos: int) -> int:
    if cupom.tipo == "porcentagem":
        desconto = round(preco_centavos * cupom.valor / 100)
    else:
        desconto = cupom.valor
    return max(0, min(desconto, preco_centavos))  # nunca deixa o preço negativo


def usos(db: Session, codigo: str) -> int:
    return db.scalar(select(func.count()).where(Agendamento.cupom_codigo == codigo)) or 0


def validar(db: Session, codigo: str, telefone: str | None = None) -> Cupom:
    """Devolve o cupom, ou responde 422 com o motivo em português."""
    codigo = limpar_codigo(codigo)
    cupom = db.scalar(select(Cupom).where(Cupom.codigo == codigo)) if codigo else None
    if cupom is None or not cupom.ativo:
        raise HTTPException(status_code=422, detail="Cupom inválido. Confira o código.")
    if cupom.validade and cupom.validade < horarios.agora().date():
        raise HTTPException(status_code=422, detail=f"Esse cupom venceu em {cupom.validade:%d/%m/%Y}.")
    if cupom.limite_usos is not None and usos(db, codigo) >= cupom.limite_usos:
        raise HTTPException(status_code=422, detail="Esse cupom já esgotou.")
    if cupom.uma_vez_por_cliente and telefone:
        ja_usou = db.scalar(select(Agendamento.id).where(
            Agendamento.cupom_codigo == codigo, Agendamento.cliente_telefone == telefone,
        ).limit(1))
        if ja_usou:
            raise HTTPException(status_code=422, detail="Você já usou esse cupom.")
    return cupom
