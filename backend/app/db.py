"""Conexão com o PostgreSQL usando SQLAlchemy."""

from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings

# O "engine" sabe como falar com o banco; a "sessão" é uma conversa com ele.
engine = create_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


class Base(DeclarativeBase):
    """Classe-mãe de todas as tabelas (models)."""


def get_db() -> Iterator[Session]:
    """Abre uma sessão por requisição e fecha no final (usado com Depends no FastAPI)."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
