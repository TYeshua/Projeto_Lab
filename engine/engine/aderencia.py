"""Cálculo de aderência ao cronograma do Plano de Trabalho e semáforo de acompanhamento."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime


def _eh_data_pura(valor: object) -> bool:
    """Garante que o valor seja estritamente datetime.date e não datetime.datetime."""
    return isinstance(valor, date) and not isinstance(valor, datetime)


def _eh_inteiro_puro(valor: object) -> bool:
    """Garante que o valor seja int e não bool."""
    return isinstance(valor, int) and not isinstance(valor, bool)


def _eh_numero_puro(valor: object) -> bool:
    """Garante que o valor seja int ou float e não bool."""
    return isinstance(valor, (int, float)) and not isinstance(valor, bool)


@dataclass(frozen=True)
class Atividade:
    """Atividade prevista no cronograma com duração em meses e progresso validado."""

    start_month: int
    end_month: int
    progresso_validado: float

    def __post_init__(self) -> None:
        if not _eh_inteiro_puro(self.start_month) or self.start_month < 1:
            raise ValueError("start_month deve ser um inteiro maior ou igual a 1.")
        if not _eh_inteiro_puro(self.end_month) or self.end_month < self.start_month:
            raise ValueError("end_month deve ser um inteiro maior ou igual a start_month.")
        progresso_valido = _eh_numero_puro(self.progresso_validado) and (
            0.0 <= float(self.progresso_validado) <= 100.0
        )
        if not progresso_valido:
            raise ValueError("progresso_validado deve estar entre 0 e 100.")


@dataclass(frozen=True)
class Limites:
    """Limiares percentuais configuráveis do laboratório para classificação do semáforo."""

    atencao: float = 10
    critico: float = 25
    fora_do_plano: float = 25

    def __post_init__(self) -> None:
        if (
            not _eh_numero_puro(self.atencao)
            or not _eh_numero_puro(self.critico)
            or not _eh_numero_puro(self.fora_do_plano)
        ):
            raise ValueError("Os limites devem ser valores numéricos.")
        if not (0.0 < float(self.atencao) < float(self.critico) <= 100.0):
            raise ValueError("Os limites devem respeitar 0 < atencao < critico <= 100.")
        if not (0.0 <= float(self.fora_do_plano) <= 100.0):
            raise ValueError("O limite fora_do_plano deve estar entre 0 e 100.")


def mes_atual(inicio: date, hoje: date, total_meses: int) -> int:
    """Calcula o mês corrente do plano limitado ao intervalo [0, total_meses]."""
    if not _eh_data_pura(inicio) or not _eh_data_pura(hoje):
        raise ValueError("inicio e hoje devem ser objetos datetime.date.")
    if not _eh_inteiro_puro(total_meses) or total_meses < 1:
        raise ValueError("total_meses deve ser um inteiro maior ou igual a 1.")
    if hoje < inicio:
        return 0
    calculado = (hoje.year - inicio.year) * 12 + hoje.month - inicio.month + 1
    return max(0, min(calculado, total_meses))


def planejado_ate(atividades: list[Atividade], mes: int) -> float:
    """Calcula o percentual planejado ponderado pela duração das atividades até o mês informado."""
    if not _eh_inteiro_puro(mes) or mes < 0:
        raise ValueError("mes deve ser um inteiro maior ou igual a 0.")
    if not atividades:
        return 0.0

    peso_total = 0
    soma_ponderada = 0.0
    for atividade in atividades:
        duracao = atividade.end_month - atividade.start_month + 1
        fracao = min(max((mes - atividade.start_month + 1) / duracao, 0.0), 1.0)
        peso_total += duracao
        soma_ponderada += duracao * fracao

    return round((soma_ponderada / peso_total) * 100.0, 1)


def realizado(atividades: list[Atividade]) -> float:
    """Calcula o percentual realizado ponderado pela duração das atividades."""
    if not atividades:
        return 0.0

    peso_total = 0
    soma_ponderada = 0.0
    for atividade in atividades:
        duracao = atividade.end_month - atividade.start_month + 1
        peso_total += duracao
        soma_ponderada += duracao * float(atividade.progresso_validado)

    return round(soma_ponderada / peso_total, 1)


def semaforo(
    planejado: float,
    realizado: float,
    silencio: int,
    pct_fora: float,
    limites: Limites = Limites(),
) -> str:
    """Determina o estado do semáforo (NO_PRAZO, ATENCAO ou CRITICO)."""
    entradas_numericas = (
        _eh_numero_puro(planejado)
        and _eh_numero_puro(realizado)
        and _eh_numero_puro(pct_fora)
    )
    if not entradas_numericas:
        raise ValueError("planejado, realizado e pct_fora devem ser valores numéricos.")
    if not _eh_inteiro_puro(silencio) or silencio < 0:
        raise ValueError("silencio deve ser um inteiro maior ou igual a 0.")
    if not (0.0 <= float(pct_fora) <= 100.0):
        raise ValueError("pct_fora deve estar entre 0 e 100.")

    # Arredondar em 9 casas evita ruído IEEE 754 nas fronteiras exatas (-10 e -25).
    gap = round(float(realizado) - float(planejado), 9)

    if gap < -float(limites.critico) or silencio >= 2:
        return "CRITICO"
    fora_acima = float(pct_fora) >= float(limites.fora_do_plano)
    if gap < -float(limites.atencao) or silencio >= 1 or fora_acima:
        return "ATENCAO"
    return "NO_PRAZO"
