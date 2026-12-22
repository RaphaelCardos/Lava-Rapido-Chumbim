"""Formatos de entrada e saída da API (validação feita pelo Pydantic)."""

import re
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints


# ---------------------------------------------------------------------------
# Validações reaproveitadas
# ---------------------------------------------------------------------------
def _telefone(valor: str) -> str:
    """Aceita '(11) 98765-4321', '11987654321'... e guarda só os números."""
    numeros = re.sub(r"\D", "", valor)
    if len(numeros) not in (10, 11):
        raise ValueError("Telefone deve ter DDD + número, ex.: (11) 98765-4321")
    return numeros


def _placa(valor: str) -> str:
    """Aceita 'abc-1d23' e guarda 'ABC1D23'. Formato antigo (ABC1234) ou Mercosul (ABC1D23)."""
    placa = re.sub(r"[^A-Z0-9]", "", valor.upper())
    if not re.fullmatch(r"[A-Z]{3}[0-9][A-Z0-9][0-9]{2}", placa):
        raise ValueError("Placa inválida. Use ABC1234 ou ABC1D23")
    return placa


FormaPagamento = Literal["pix", "dinheiro", "cartao"]
Telefone = Annotated[str, AfterValidator(_telefone)]
Placa = Annotated[str, AfterValidator(_placa)]
Nome = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]


# ---------------------------------------------------------------------------
# Loja e serviços
# ---------------------------------------------------------------------------
class LojaOut(BaseModel):
    nome: str
    slogan: str
    funcionamento: str  # ex.: "Segunda a sábado, das 8h às 18h"
    pagamento: str
    whatsapp: str  # só números, ex.: "5511987654321" ("" = sem WhatsApp)
    pix: str  # chave Pix da loja ("" = não mostra)
    endereco: str  # "" = o site esconde a parte "Onde estamos"
    capacidade: int  # carros ao mesmo tempo
    aberto: bool  # está aberto agora?
    situacao: str  # ex.: "Aberto agora · até 22h" ou "Fechado · abre sex 18h30"


class ServicoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)  # permite criar a partir de um model do SQLAlchemy

    id: int
    nome: str
    preco_centavos: int
    duracao_minutos: int
    descricao: str
    icone: str


class DiaDisponivel(BaseModel):
    dia: date
    livres: int  # quantos horários ainda dá para agendar nesse dia
    fechado: bool  # True = a loja não abre nesse dia (ex.: domingo)


# ---------------------------------------------------------------------------
# Conta do cliente
# ---------------------------------------------------------------------------
class CadastroIn(BaseModel):
    nome: Nome
    telefone: Telefone
    placa: Placa
    senha: str = Field(min_length=6, max_length=100)


class LoginIn(BaseModel):
    telefone: Telefone
    senha: str


class ClienteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    telefone: str
    placa: str
    admin: bool = False  # True = vê o Painel do administrador


class PerfilIn(BaseModel):
    nome: Nome
    placa: Placa


class SessaoOut(BaseModel):
    token: str
    cliente: ClienteOut


# ---------------------------------------------------------------------------
# Agendamentos
# ---------------------------------------------------------------------------
class AgendamentoIn(BaseModel):
    """O que é enviado para agendar.

    Logado (app): só servico_id e inicio; nome e telefone vêm da conta. A placa é opcional
    (se vier, vale só para esse agendamento; se não, usa a do perfil).
    Sem login (site): nome, telefone e placa são obrigatórios.
    """

    servico_id: int
    inicio: datetime
    cliente_nome: Nome | None = None
    cliente_telefone: Telefone | None = None
    placa: Placa | None = None
    cupom: str | None = Field(default=None, max_length=30)  # código do cupom de desconto (opcional)
    pagamento: FormaPagamento | None = None  # como vai pagar no local (o app e o site pedem)
    origem: Literal["app", "site"] | None = None  # por onde foi agendado (fica no rastro do painel)


class AgendamentoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    servico: ServicoOut
    cliente_nome: str
    placa: str
    inicio: datetime
    fim: datetime
    preco_centavos: int  # valor a pagar (já com o desconto do cupom)
    desconto_centavos: int
    cupom_codigo: str | None
    pagamento_previsto: FormaPagamento | None


class CupomAplicado(BaseModel):
    """Resposta de "esse cupom vale?" (antes de agendar)."""

    codigo: str
    descricao: str  # ex.: "10% de desconto"
    desconto_centavos: int
    preco_final_centavos: int

