"""Configurações do app.

Tudo que pode mudar de um lava jato para outro fica aqui, num lugar só.
O app de celular não tem nada disso escrito nele: ele pergunta à API (rota /api/loja).
O endereço do banco vem da variável de ambiente DATABASE_URL (ou do arquivo .env).
"""

from datetime import time

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://lavajato:lavajato@localhost:5433/lavajato"

    @field_validator("database_url")
    @classmethod
    def usar_psycopg(cls, url: str) -> str:
        """O Render (e outros serviços) entrega 'postgresql://...' ou 'postgres://...'.
        O SQLAlchemy precisa saber qual biblioteca usar, então trocamos por 'postgresql+psycopg://'."""
        for prefixo in ("postgres://", "postgresql://"):
            if url.startswith(prefixo):
                return "postgresql+psycopg://" + url[len(prefixo):]
        return url


settings = Settings()

# Dados da loja (aparecem no app)
NOME_DA_LOJA = "Lava Jato do Chumbinho"
SLOGAN = "Seu carro sempre como novo"
FORMAS_DE_PAGAMENTO = "Dinheiro, Pix ou cartão, no local"

# Regras de agendamento
ABERTURA = time(8, 0)          # abre às 8h
FECHAMENTO = time(18, 0)       # fecha às 18h
DIAS_FECHADOS = {6}            # 0 = segunda ... 6 = domingo
INTERVALO_MINUTOS = 30         # de quanto em quanto tempo começa um horário
CAPACIDADE = 2                 # quantos carros podem ser lavados ao mesmo tempo

# Serviços cadastrados na primeira vez que a API sobe. Depois disso, valem os do banco
# (dá para mudar preço, descrição ou ícone direto na tabela "servicos").
# Ícones: nomes do Ionicons, veja https://icons.expo.fyi
SERVICOS_INICIAIS = [
    # nome, preço em centavos, duração em minutos, descrição, ícone
    ("Lavagem simples", 4000, 30, "Lavagem externa, rodas e secagem.", "water-outline"),
    ("Lavagem completa", 7000, 60, "Externa + aspiração e limpeza interna.", "car-sport-outline"),
    ("Completa + cera", 10000, 90, "Completa com enceramento e brilho prolongado.", "sparkles-outline"),
]
