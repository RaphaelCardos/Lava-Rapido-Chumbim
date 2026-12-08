"""Configurações do app.

Tudo que pode mudar de um lava jato para outro fica aqui, num lugar só.
O endereço do banco vem da variável de ambiente DATABASE_URL (ou do arquivo .env).
"""

from datetime import time

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://lavajato:lavajato@localhost:5432/lavajato"


settings = Settings()

# Regras do lava jato (fixas no código para manter o exemplo simples)
ABERTURA = time(8, 0)          # abre às 8h
FECHAMENTO = time(18, 0)       # fecha às 18h
DIAS_FECHADOS = {6}            # 0 = segunda ... 6 = domingo
INTERVALO_MINUTOS = 30         # de quanto em quanto tempo começa um horário
CAPACIDADE = 2                 # quantos carros podem ser lavados ao mesmo tempo
