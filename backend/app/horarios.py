"""A regra principal do app: descobrir quais horários ainda estão livres.

Ideia: andamos pelo dia de 30 em 30 minutos. Para cada horário, contamos quantos
carros já estariam sendo lavados naquele intervalo. Se for menos que a CAPACIDADE,
o horário está livre.
"""

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from .config import CAPACIDADE, FUSO, HORARIO_POR_DIA, INTERVALO_MINUTOS
from .models import Agendamento, DiaEspecial, Servico


def agora() -> datetime:
    """Separado numa função para os testes poderem "congelar" o relógio."""
    # Hora de Brasília, sem fuso no objeto (os agendamentos são guardados assim também).
    return datetime.now(ZoneInfo(FUSO)).replace(second=0, microsecond=0, tzinfo=None)


def carros_ao_mesmo_tempo(agendamentos: list[Agendamento], inicio: datetime, fim: datetime) -> int:
    """Maior número de agendamentos acontecendo juntos dentro de [inicio, fim)."""
    # Só precisamos checar o início do intervalo e os momentos em que algum carro começa.
    momentos = [inicio] + [a.inicio for a in agendamentos if inicio <= a.inicio < fim]
    return max(
        sum(1 for a in agendamentos if a.inicio <= m < a.fim)
        for m in momentos
    )


def travar_agenda(db: Session) -> None:
    """Trava a agenda até o fim da transação (commit). Se dois clientes confirmarem o mesmo
    horário no mesmo instante, o segundo espera o primeiro terminar e aí vê que o horário lotou."""
    db.execute(text("SELECT pg_advisory_xact_lock(20261209)"))


def texto_hora(t: time) -> str:
    """time(18, 30) -> "18h30", time(7, 0) -> "7h"."""
    return f"{t.hour}h" if t.minute == 0 else f"{t.hour}h{t.minute:02d}"


def expediente(db: Session, dia: date) -> tuple[time, time] | None:
    """(abre, fecha) do dia, ou None se estiver fechado.
    Vale primeiro o que o dono marcou no site para aquele dia (trabalho extra ou folga);
    se não marcou nada, vale o horário normal da semana (HORARIO_POR_DIA no config.py)."""
    especial = db.scalar(select(DiaEspecial).where(DiaEspecial.dia == dia))
    if especial is not None:
        return (especial.abre, especial.fecha) if especial.abre and especial.fecha else None
    return HORARIO_POR_DIA.get(dia.weekday())


def horarios_livres(db: Session, dia: date, servico: Servico, ignorar: int | None = None) -> list[datetime]:
    """Horários em que o serviço cabe. ignorar = id de um agendamento que está sendo remarcado
    (ele não conta como ocupando a vaga dele mesmo)."""
    horario = expediente(db, dia)
    if horario is None:  # dia fechado
        return []

    abre = datetime.combine(dia, horario[0])
    fecha = datetime.combine(dia, horario[1])
    duracao = timedelta(minutes=servico.duracao_minutos)

    # Busca no banco só os agendamentos daquele dia.
    do_dia = list(db.scalars(
        select(Agendamento).where(
            Agendamento.inicio < fecha, Agendamento.fim > abre,
            Agendamento.status != "faltou",  # quem faltou não ocupa a vaga
            Agendamento.id != (ignorar or 0),
        )
    ))

    livres = []
    horario = abre
    while horario + duracao <= fecha:  # o serviço precisa terminar antes de fechar
        no_futuro = horario > agora()
        tem_vaga = carros_ao_mesmo_tempo(do_dia, horario, horario + duracao) < CAPACIDADE
        if no_futuro and tem_vaga:
            livres.append(horario)
        horario += timedelta(minutes=INTERVALO_MINUTOS)
    return livres
