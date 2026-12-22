"""Prepara o banco quando a API sobe.

- Cria as tabelas que ainda não existem.
- Adiciona colunas novas em tabelas antigas (o create_all não faz isso sozinho).
  Assim quem já tinha o banco da versão anterior não perde os agendamentos.
  Em projeto maior, use Alembic para isso (migrações versionadas).
- Cadastra os serviços iniciais na primeira vez.
"""

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from .config import SERVICOS_INICIAIS
from .db import Base, engine
from .models import Servico

COLUNAS_NOVAS = [
    "ALTER TABLE servicos ADD COLUMN IF NOT EXISTS descricao VARCHAR(200) NOT NULL DEFAULT ''",
    "ALTER TABLE servicos ADD COLUMN IF NOT EXISTS icone VARCHAR(40) NOT NULL DEFAULT 'car-outline'",
    "ALTER TABLE servicos ADD COLUMN IF NOT EXISTS excluido BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE servicos ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT TRUE",
    "ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS cliente_id INTEGER REFERENCES clientes(id)",
    "CREATE INDEX IF NOT EXISTS ix_agendamentos_cliente_id ON agendamentos (cliente_id)",
    # Painel do administrador
    "ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS preco_centavos INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'agendado'",
    "ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS forma_pagamento VARCHAR(20)",
    "ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS cupom_codigo VARCHAR(30)",
    "ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS pagamento_previsto VARCHAR(20)",
    "ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS criado_em TIMESTAMP",
    "ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS origem VARCHAR(10)",
    "ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS desconto_centavos INTEGER NOT NULL DEFAULT 0",
    "CREATE INDEX IF NOT EXISTS ix_agendamentos_cupom_codigo ON agendamentos (cupom_codigo)",
    # Agendamentos antigos (de antes do preço ser copiado) ficam com o preço atual do serviço.
    "UPDATE agendamentos a SET preco_centavos = s.preco_centavos FROM servicos s "
    "WHERE a.servico_id = s.id AND a.preco_centavos = 0",
    # Ícone de moto (novo): serviço com "moto" no nome ganha o ícone. Roda uma vez só:
    # depois que algum serviço usa "moto", não mexe mais (o dono pode trocar no Painel).
    "UPDATE servicos SET icone = 'moto' WHERE nome ILIKE '%moto%' "
    "AND NOT EXISTS (SELECT 1 FROM servicos WHERE icone = 'moto')",
]


def preparar_banco() -> None:
    Base.metadata.create_all(engine)
    with engine.begin() as conexao:
        for comando in COLUNAS_NOVAS:
            conexao.execute(text(comando))

    with Session(engine) as db:
        existentes = {s.nome: s for s in db.scalars(select(Servico))}
        for nome, preco, duracao, descricao, icone in SERVICOS_INICIAIS:
            servico = existentes.get(nome)
            if servico is None and not existentes:
                db.add(Servico(nome=nome, preco_centavos=preco, duracao_minutos=duracao,
                               descricao=descricao, icone=icone))
            elif servico is not None and not servico.descricao:
                # Banco da versão anterior: completa descrição e ícone que ainda não existiam.
                servico.descricao, servico.icone = descricao, icone
        db.commit()
