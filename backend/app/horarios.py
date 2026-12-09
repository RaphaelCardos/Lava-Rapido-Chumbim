"""A regra principal do app: descobrir quais horários ainda estão livres.

Ideia: andamos pelo dia de 30 em 30 minutos. Para cada horário, contamos quantos
carros já estariam sendo lavados naquele intervalo. Se for menos que a CAPACIDADE,
o horário está livre.
"""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import CAPACIDADE, FUSO, HORARIO_POR_DIA, INTERVALO_MINUTOS
from .models import Agendamento, Servico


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


def horarios_livres(db: Session, dia: date, servico: Servico) -> list[datetime]:
    horario = HORARIO_POR_DIA.get(dia.weekday())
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
