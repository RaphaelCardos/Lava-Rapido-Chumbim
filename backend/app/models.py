"""Tabelas do banco. Cada classe vira uma tabela no PostgreSQL."""

from datetime import date, datetime, time

from sqlalchemy import Date, DateTime, ForeignKey, String, Time, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .config import telefones_admin
from .db import Base


class Servico(Base):
    __tablename__ = "servicos"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(100))
    preco_centavos: Mapped[int]          # guardamos dinheiro em centavos para evitar erro de arredondamento
    duracao_minutos: Mapped[int]
    descricao: Mapped[str] = mapped_column(String(200), default="")
    icone: Mapped[str] = mapped_column(String(40), default="car-outline")  # nome do ícone no app
    ativo: Mapped[bool] = mapped_column(default=True)  # False = some do app sem apagar o histórico
    # Excluído pelo dono no Painel: some de tudo, mas a linha fica para o histórico e o financeiro.
    excluido: Mapped[bool] = mapped_column(default=False)


class Cliente(Base):
    __tablename__ = "clientes"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(100))
    telefone: Mapped[str] = mapped_column(String(11), unique=True)  # só números: 11987654321
    placa: Mapped[str] = mapped_column(String(7))
    senha_hash: Mapped[str] = mapped_column(String(200))  # NUNCA guardamos a senha em si
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    @property
    def admin(self) -> bool:
        """Administrador = telefone está na lista do config.py (não fica guardado no banco)."""
        return self.telefone in telefones_admin()


class Sessao(Base):
    """Cada login gera um "token" (uma senha temporária aleatória) que o app manda nas requisições."""

    __tablename__ = "sessoes"

    token: Mapped[str] = mapped_column(String(64), primary_key=True)
    cliente_id: Mapped[int] = mapped_column(ForeignKey("clientes.id", ondelete="CASCADE"), index=True)
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    cliente: Mapped[Cliente] = relationship()


class Agendamento(Base):
    __tablename__ = "agendamentos"

    id: Mapped[int] = mapped_column(primary_key=True)
    servico_id: Mapped[int] = mapped_column(ForeignKey("servicos.id"))
    # Quem agendou pelo app fica ligado à conta. Pelo site (sem login) fica vazio.
    cliente_id: Mapped[int | None] = mapped_column(ForeignKey("clientes.id"), index=True)
    # Nome, telefone e placa são copiados no momento do agendamento (histórico não muda se o perfil mudar).
    cliente_nome: Mapped[str] = mapped_column(String(100))
    cliente_telefone: Mapped[str] = mapped_column(String(20))
    placa: Mapped[str] = mapped_column(String(10))
    inicio: Mapped[datetime] = mapped_column(DateTime, index=True)
    fim: Mapped[datetime] = mapped_column(DateTime, index=True)

    # Preço copiado na hora de agendar: se o preço do serviço mudar depois, o financeiro não muda.
    preco_centavos: Mapped[int] = mapped_column(default=0)
    # "agendado" -> o administrador marca "concluido" (com a forma de pagamento) ou "faltou".
    status: Mapped[str] = mapped_column(String(20), default="agendado")
    forma_pagamento: Mapped[str | None] = mapped_column(String(20))  # dinheiro, pix ou cartao
    # Como o cliente disse que vai pagar (pix, dinheiro ou cartao). O que valeu mesmo fica em forma_pagamento.
    pagamento_previsto: Mapped[str | None] = mapped_column(String(20))
    # Rastro: quando e por onde foi agendado (app, site ou painel). Hora de Brasília.
    criado_em: Mapped[datetime | None] = mapped_column(DateTime)
    origem: Mapped[str | None] = mapped_column(String(10))
    # Cupom usado (se houver). preco_centavos acima já é o valor com o desconto.
    cupom_codigo: Mapped[str | None] = mapped_column(String(30), index=True)
    desconto_centavos: Mapped[int] = mapped_column(default=0)

    servico: Mapped[Servico] = relationship()
    # passive_deletes: ao apagar o agendamento, o banco apaga o histórico junto (ON DELETE CASCADE).
    historico: Mapped[list["Historico"]] = relationship(order_by="Historico.id", passive_deletes=True)

    @property
    def tem_conta(self) -> bool:
        return self.cliente_id is not None


class Cupom(Base):
    """Cupom de desconto criado pelo administrador no Painel."""

    __tablename__ = "cupons"

    id: Mapped[int] = mapped_column(primary_key=True)
    codigo: Mapped[str] = mapped_column(String(30), unique=True)  # sempre em MAIÚSCULAS, ex.: BEMVINDO10
    tipo: Mapped[str] = mapped_column(String(12))  # "porcentagem" (10 = 10%) ou "valor" (em centavos)
    valor: Mapped[int]
    validade: Mapped[date | None] = mapped_column(Date)  # último dia que vale (vazio = não vence)
    limite_usos: Mapped[int | None]  # quantas vezes pode ser usado no total (vazio = sem limite)
    uma_vez_por_cliente: Mapped[bool] = mapped_column(default=True)
    ativo: Mapped[bool] = mapped_column(default=True)
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class DiaEspecial(Base):
    """Dia com horário diferente do normal (HORARIO_POR_DIA no config.py), marcado pelo dono no site.
    Com abre e fecha = dia de trabalho extra (ou horário trocado). Sem os dois = folga (fechado)."""

    __tablename__ = "dias_especiais"

    id: Mapped[int] = mapped_column(primary_key=True)
    dia: Mapped[date] = mapped_column(Date, unique=True)
    abre: Mapped[time | None] = mapped_column(Time)
    fecha: Mapped[time | None] = mapped_column(Time)


class Historico(Base):
    """Rastro de cada agendamento: criado, remarcado, dados trocados, concluído, faltou..."""

    __tablename__ = "historico"

    id: Mapped[int] = mapped_column(primary_key=True)
    agendamento_id: Mapped[int] = mapped_column(ForeignKey("agendamentos.id", ondelete="CASCADE"), index=True)
    quando: Mapped[datetime] = mapped_column(DateTime)  # hora de Brasília
    texto: Mapped[str] = mapped_column(String(300))

