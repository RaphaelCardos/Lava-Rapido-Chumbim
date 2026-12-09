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
# WhatsApp da loja: só números, com 55 (Brasil) + DDD + número. Ex.: "5511987654321".
# Vazio = o botão de WhatsApp some do app e do site.
WHATSAPP = "5528999816819"

# Regras de agendamento
# Horário de cada dia: dia da semana -> (abre, fecha). Dia que não está aqui = fechado.
# 0 = segunda, 1 = terça, 2 = quarta, 3 = quinta, 4 = sexta, 5 = sábado, 6 = domingo
HORARIO_POR_DIA = {
    4: (time(18, 30), time(22, 0)),  # sexta, das 18h30 às 22h
    5: (time(7, 0), time(16, 0)),    # sábado, das 7h às 16h
    6: (time(10, 0), time(15, 0)),   # domingo, das 10h às 15h
}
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
