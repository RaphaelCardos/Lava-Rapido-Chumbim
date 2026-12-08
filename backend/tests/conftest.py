import os
from datetime import datetime

# Os testes usam um banco separado para não bagunçar o de desenvolvimento.
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://lavajato:lavajato@localhost:5433/lavajato_test"
)

import pytest
from fastapi.testclient import TestClient

from app import horarios
from app.db import Base, engine
from app.main import app


@pytest.fixture()
def client(monkeypatch):
    Base.metadata.drop_all(engine)  # começa cada teste com o banco limpo
    # "Congela" o relógio numa segunda-feira às 7h, antes de abrir.
    monkeypatch.setattr(horarios, "agora", lambda: datetime(2027, 1, 4, 7, 0))
    with TestClient(app) as c:
        yield c
