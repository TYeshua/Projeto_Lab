"""Cálculo de janelas periódicas de relatórios (slots) e contagem de silêncio."""

from __future__ import annotations

import calendar
from dataclasses import dataclass
from datetime import date, datetime, timedelta

FREQUENCIAS_VALIDAS: frozenset[str] = frozenset({"WEEKLY", "BIWEEKLY", "MONTHLY"})


@dataclass(frozen=True)
class Slot:
    """Representa o intervalo de referência e a data limite de um relatório periódico."""

    period_start: date
    period_end: date
    due_date: date


def _eh_data_pura(valor: object) -> bool:
    """Garante que o valor seja estritamente datetime.date e não datetime.datetime."""
    return isinstance(valor, date) and not isinstance(valor, datetime)


def _eh_inteiro_puro(valor: object) -> bool:
    """Garante que o valor seja int e não bool."""
    return isinstance(valor, int) and not isinstance(valor, bool)


def _recortar_vencimento(candidato: date, period_start: date, period_end: date) -> date:
    """Aplica a regra de recorte: fora do período recortado, vence em period_end."""
    if candidato < period_start or candidato > period_end:
        return period_end
    return candidato


def _duracao_dias(slot: Slot) -> int:
    """Retorna a quantidade inclusiva de dias de um slot."""
    return (slot.period_end - slot.period_start).days + 1


def _limite_fusao(frequencia: str, slot: Slot) -> int:
    """Retorna o limite estrito (em dias) abaixo do qual um período de ponta é fundido."""
    if frequencia == "WEEKLY":
        return 4
    if frequencia == "BIWEEKLY":
        return 7
    dias_mes = calendar.monthrange(slot.period_start.year, slot.period_start.month)[1]
    return dias_mes // 2


def _fundir_periodos_curtos(slots: list[Slot], frequencia: str) -> list[Slot]:
    """Funde primeiro/último períodos com menos da metade da duração normal ao vizinho."""
    if len(slots) <= 1:
        return slots

    resultado = list(slots)

    if len(resultado) > 1 and _duracao_dias(resultado[0]) < _limite_fusao(frequencia, resultado[0]):
        primeiro = resultado.pop(0)
        vizinho = resultado[0]
        resultado[0] = Slot(
            period_start=primeiro.period_start,
            period_end=vizinho.period_end,
            due_date=vizinho.due_date,
        )

    if len(resultado) > 1 and _duracao_dias(resultado[-1]) < _limite_fusao(
        frequencia, resultado[-1]
    ):
        ultimo = resultado.pop()
        vizinho = resultado[-1]
        resultado[-1] = Slot(
            period_start=vizinho.period_start,
            period_end=ultimo.period_end,
            due_date=vizinho.due_date,
        )

    return resultado


def gerar_slots(inicio: date, fim: date, frequencia: str, dia_corte: int) -> list[Slot]:
    """Gera a lista cronológica de slots cobrindo exatamente o intervalo [inicio, fim].

    Regras de negócio:
    - WEEKLY: semanas de calendário (segunda a domingo) recortadas por [inicio, fim].
    - BIWEEKLY: blocos de 14 dias ancorados na segunda-feira da semana de inicio.
    - MONTHLY: meses de calendário recortados por [inicio, fim].
    """
    if not _eh_data_pura(inicio) or not _eh_data_pura(fim):
        raise ValueError("As datas de início e fim devem ser objetos datetime.date.")
    if fim < inicio:
        raise ValueError("A data de fim deve ser maior ou igual à data de início.")
    if not isinstance(frequencia, str) or frequencia not in FREQUENCIAS_VALIDAS:
        raise ValueError(f"Frequência inválida: {frequencia!r}. Use WEEKLY, BIWEEKLY ou MONTHLY.")
    if not _eh_inteiro_puro(dia_corte):
        raise ValueError("O dia de corte deve ser um número inteiro.")

    if frequencia in {"WEEKLY", "BIWEEKLY"}:
        if not (0 <= dia_corte <= 6):
            raise ValueError(
                "Para frequência WEEKLY ou BIWEEKLY, dia_corte deve estar entre 0 e 6."
            )
    elif not (1 <= dia_corte <= 28):
        raise ValueError("Para frequência MONTHLY, dia_corte deve estar entre 1 e 28.")

    resultado: list[Slot] = []

    if frequencia == "WEEKLY":
        segunda = inicio - timedelta(days=inicio.weekday())
        while segunda <= fim:
            domingo = segunda + timedelta(days=6)
            p_start = max(segunda, inicio)
            p_end = min(domingo, fim)
            candidato = segunda + timedelta(days=dia_corte)
            vencimento = _recortar_vencimento(candidato, p_start, p_end)
            resultado.append(Slot(period_start=p_start, period_end=p_end, due_date=vencimento))
            segunda += timedelta(days=7)
        return _fundir_periodos_curtos(resultado, frequencia)

    if frequencia == "BIWEEKLY":
        bloco_inicio = inicio - timedelta(days=inicio.weekday())
        while bloco_inicio <= fim:
            bloco_fim = bloco_inicio + timedelta(days=13)
            p_start = max(bloco_inicio, inicio)
            p_end = min(bloco_fim, fim)
            candidato = bloco_inicio + timedelta(days=7 + dia_corte)
            vencimento = _recortar_vencimento(candidato, p_start, p_end)
            resultado.append(Slot(period_start=p_start, period_end=p_end, due_date=vencimento))
            bloco_inicio += timedelta(days=14)
        return _fundir_periodos_curtos(resultado, frequencia)

    ano, mes = inicio.year, inicio.month
    while (ano, mes) <= (fim.year, fim.month):
        primeiro_dia = date(ano, mes, 1)
        ultimo_dia = date(ano, mes, calendar.monthrange(ano, mes)[1])
        p_start = max(primeiro_dia, inicio)
        p_end = min(ultimo_dia, fim)
        candidato = date(ano, mes, dia_corte)
        vencimento = _recortar_vencimento(candidato, p_start, p_end)
        resultado.append(Slot(period_start=p_start, period_end=p_end, due_date=vencimento))
        if mes == 12:
            ano += 1
            mes = 1
        else:
            mes += 1

    return _fundir_periodos_curtos(resultado, frequencia)


def contar_silencio(slots: list[Slot], entregues: set[date], hoje: date) -> int:
    """Conta quantos slots vencidos consecutivos mais recentes não tiveram entrega."""
    if not _eh_data_pura(hoje):
        raise ValueError("A data de referência 'hoje' deve ser um objeto datetime.date.")

    vencidos = sorted(
        (slot for slot in slots if slot.due_date < hoje),
        key=lambda slot: slot.period_start,
        reverse=True,
    )

    consecutivos = 0
    for slot in vencidos:
        if slot.period_start in entregues:
            break
        consecutivos += 1
    return consecutivos
