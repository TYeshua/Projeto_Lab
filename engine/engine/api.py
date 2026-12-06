"""Fachada JSON pura usada pelo Web Worker (Pyodide) e pelos scripts de automação."""

from __future__ import annotations

import sys
from datetime import date
from typing import Any

from engine import __version__
from engine.aderencia import Atividade, Limites, mes_atual, planejado_ate, realizado, semaforo
from engine.piloto import metricas_piloto as _metricas_piloto
from engine.prazos import gerar_slots
from engine.validacao import validar_plano as _validar_plano


def _resposta_erro(exc: ValueError) -> dict[str, Any]:
    """Formata um ValueError no envelope padrão de erro JSON da fachada."""
    return {
        "erro": {
            "tipo": "ValueError",
            "mensagem": str(exc),
        }
    }


def _exigir_dict(valor: object, contexto: str) -> dict[str, Any]:
    """Garante que o valor recebido seja um dicionário JSON."""
    if not isinstance(valor, dict):
        raise ValueError(f"{contexto} deve ser um objeto JSON (dict).")
    return valor


def _ler_campo(dados: dict[str, Any], chave: str) -> Any:
    """Lê uma chave obrigatória de um dicionário ou lança ValueError."""
    if chave not in dados:
        raise ValueError(f"Campo obrigatório ausente: {chave!r}.")
    return dados[chave]


def _ler_data_iso(dados: dict[str, Any], chave: str) -> date:
    """Converte uma string estritamente no formato YYYY-MM-DD em datetime.date."""
    bruto = _ler_campo(dados, chave)
    if not isinstance(bruto, str) or len(bruto) != 10:
        raise ValueError(f"O campo {chave!r} deve ser uma string ISO YYYY-MM-DD.")
    try:
        return date.fromisoformat(bruto)
    except ValueError as exc:
        raise ValueError(f"Data inválida em {chave!r}: {bruto!r}.") from exc


def _ler_inteiro(dados: dict[str, Any], chave: str) -> int:
    """Lê um inteiro puro (rejeitando booleanos) de um dicionário."""
    bruto = _ler_campo(dados, chave)
    if not isinstance(bruto, int) or isinstance(bruto, bool):
        raise ValueError(f"O campo {chave!r} deve ser um número inteiro.")
    return bruto


def _ler_numero(dados: dict[str, Any], chave: str) -> float:
    """Lê um número (int ou float, rejeitando booleanos) de um dicionário."""
    bruto = _ler_campo(dados, chave)
    if not isinstance(bruto, (int, float)) or isinstance(bruto, bool):
        raise ValueError(f"O campo {chave!r} deve ser numérico.")
    return float(bruto)


def _ler_texto(dados: dict[str, Any], chave: str) -> str:
    """Lê uma string de um dicionário."""
    bruto = _ler_campo(dados, chave)
    if not isinstance(bruto, str):
        raise ValueError(f"O campo {chave!r} deve ser uma string.")
    return bruto


def _construir_limites(bruto: object) -> Limites:
    """Constrói Limites a partir de um dicionário opcional."""
    if bruto is None:
        return Limites()
    dados = _exigir_dict(bruto, "O campo 'limites'")
    padrao = Limites()
    atencao = _ler_numero(dados, "atencao") if "atencao" in dados else padrao.atencao
    critico = _ler_numero(dados, "critico") if "critico" in dados else padrao.critico
    fora_do_plano = (
        _ler_numero(dados, "fora_do_plano") if "fora_do_plano" in dados else padrao.fora_do_plano
    )
    return Limites(atencao=atencao, critico=critico, fora_do_plano=fora_do_plano)


def _construir_atividades(bruto: object) -> list[Atividade]:
    """Constrói a lista de Atividade a partir de uma lista JSON de objetos."""
    if not isinstance(bruto, list):
        raise ValueError("O campo 'atividades' deve ser uma lista de objetos.")
    # Fase 2A (Bloco B): numa hierarquia, só as atividades sem filhas entram na conta; o pai é a
    # soma delas e contá-lo também dobraria o planejado.
    pais = {
        item.get("parent_id")
        for item in bruto
        if isinstance(item, dict) and item.get("parent_id") is not None
    }
    resultado: list[Atividade] = []
    for indice, item in enumerate(bruto):
        dados_item = _exigir_dict(item, f"O item {indice} de 'atividades'")
        if dados_item.get("id") is not None and dados_item.get("id") in pais:
            continue
        resultado.append(
            Atividade(
                start_month=_ler_inteiro(dados_item, "start_month"),
                end_month=_ler_inteiro(dados_item, "end_month"),
                progresso_validado=_ler_numero(dados_item, "progresso_validado"),
            )
        )
    return resultado


def versao() -> dict[str, Any]:
    """Retorna a versão do pacote engine e a versão curta do interpretador Python."""
    return {
        "engine": __version__,
        "python": sys.version.split()[0],
    }


def slots(payload: dict[str, Any]) -> dict[str, Any]:
    """Gera os slots periódicos em formato JSON ISO a partir dos parâmetros do plano."""
    try:
        dados = _exigir_dict(payload, "O payload")
        inicio = _ler_data_iso(dados, "inicio")
        fim = _ler_data_iso(dados, "fim")
        frequencia = _ler_texto(dados, "frequencia")
        dia_corte = _ler_inteiro(dados, "dia_corte")
        gerados = gerar_slots(inicio=inicio, fim=fim, frequencia=frequencia, dia_corte=dia_corte)
        return {
            "slots": [
                {
                    "period_start": item.period_start.isoformat(),
                    "period_end": item.period_end.isoformat(),
                    "due_date": item.due_date.isoformat(),
                }
                for item in gerados
            ]
        }
    except ValueError as exc:
        return _resposta_erro(exc)


def status_pesquisador(payload: dict[str, Any]) -> dict[str, Any]:
    """Calcula mês atual, planejado, realizado, gap e semáforo de um pesquisador."""
    try:
        dados = _exigir_dict(payload, "O payload")
        inicio = _ler_data_iso(dados, "inicio")
        hoje = _ler_data_iso(dados, "hoje")
        total_meses = _ler_inteiro(dados, "total_meses")
        atividades = _construir_atividades(_ler_campo(dados, "atividades"))
        silencio = _ler_inteiro(dados, "silencio")
        pct_fora = _ler_numero(dados, "pct_fora")
        limites = _construir_limites(dados.get("limites"))

        mes = mes_atual(inicio=inicio, hoje=hoje, total_meses=total_meses)
        pct_planejado = planejado_ate(atividades=atividades, mes=mes)
        pct_realizado = realizado(atividades=atividades)
        gap = round(pct_realizado - pct_planejado, 1)
        estado_semaforo = semaforo(
            planejado=pct_planejado,
            realizado=pct_realizado,
            silencio=silencio,
            pct_fora=pct_fora,
            limites=limites,
        )
        return {
            "mes": mes,
            "planejado": pct_planejado,
            "realizado": pct_realizado,
            "gap": gap,
            "semaforo": estado_semaforo,
        }
    except ValueError as exc:
        return _resposta_erro(exc)


def validar_plano(payload: dict[str, Any]) -> dict[str, Any]:
    """Valida o Plano de Trabalho (formato do snapshot) e devolve erros, avisos e completude."""
    try:
        return _validar_plano(_exigir_dict(payload, "O payload"))
    except ValueError as exc:
        return _resposta_erro(exc)


def metricas_piloto(payload: dict[str, Any]) -> dict[str, Any]:
    """Calcula as métricas agregadas do piloto a partir dos fatos retornados por pilot_facts."""
    try:
        return _metricas_piloto(_exigir_dict(payload, "O payload"))
    except ValueError as exc:
        return _resposta_erro(exc)


def exemplo_diagnostico() -> dict[str, Any]:
    """Executa um cenário determinístico de diagnóstico que resulta em ATENCAO."""
    return status_pesquisador(
        {
            "inicio": "2026-09-01",
            "hoje": "2026-12-01",
            "total_meses": 12,
            "atividades": [
                {"start_month": 1, "end_month": 4, "progresso_validado": 30},
                {"start_month": 5, "end_month": 8, "progresso_validado": 0},
                {"start_month": 9, "end_month": 12, "progresso_validado": 0},
            ],
            "silencio": 0,
            "pct_fora": 0,
        }
    )
