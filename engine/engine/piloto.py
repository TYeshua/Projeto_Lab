"""Cálculo puro das métricas do piloto a partir dos fatos entregues pelo banco."""

from __future__ import annotations

import math
from datetime import UTC, date, datetime
from typing import Any

META_ENTREGUES_NO_PRAZO_PCT = 85.0
META_TEMPO_PREENCHIMENTO_S = 180.0
META_TEMPO_REVISAO_H = 72.0
META_DESISTENCIA_ABA_PCT = 20.0

ORDEM_NIVEIS = ("IC", "MESTRADO", "DOUTORADO", "POSDOC", "OUTRO", "NAO_INFORMADO")


def _parse_date(valor: object, campo: str) -> date:
    if not isinstance(valor, str) or len(valor) != 10:
        raise ValueError(f"O campo {campo!r} deve ser uma data ISO YYYY-MM-DD.")
    try:
        return date.fromisoformat(valor)
    except ValueError as exc:
        raise ValueError(f"Data inválida em {campo!r}: {valor!r}.") from exc


def _parse_datetime(valor: object, campo: str) -> datetime:
    if not isinstance(valor, str) or not valor.strip():
        raise ValueError(f"O campo {campo!r} deve ser uma data/hora ISO 8601.")
    texto = valor.strip()
    if texto.endswith("Z"):
        texto = f"{texto[:-1]}+00:00"
    try:
        dt = datetime.fromisoformat(texto)
    except ValueError as exc:
        raise ValueError(f"Data/hora inválida em {campo!r}: {valor!r}.") from exc
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _mediana(valores: list[float]) -> float | None:
    if not valores:
        return None
    ordenados = sorted(valores)
    n = len(ordenados)
    meio = n // 2
    if n % 2 == 1:
        return round(ordenados[meio], 1)
    return round((ordenados[meio - 1] + ordenados[meio]) / 2.0, 1)


def _percentil_nearest_rank(valores: list[float], p: float) -> float | None:
    if not valores:
        return None
    ordenados = sorted(valores)
    indice = max(0, min(len(ordenados) - 1, math.ceil((p / 100.0) * len(ordenados)) - 1))
    return round(ordenados[indice], 1)


def _validar_prazo(item: object, idx: int) -> dict[str, Any]:
    if not isinstance(item, dict):
        raise ValueError(f"O item {idx} de 'prazos' deve ser um objeto JSON.")

    vencimento = _parse_date(item.get("vencimento"), f"prazos[{idx}].vencimento")
    status = item.get("status")
    if status is not None and not isinstance(status, str):
        raise ValueError(f"O campo 'prazos[{idx}].status' deve ser texto ou nulo.")

    enviado_raw = item.get("enviado_em")
    enviado_em = (
        _parse_datetime(enviado_raw, f"prazos[{idx}].enviado_em")
        if enviado_raw is not None
        else None
    )

    enviado_local_raw = item.get("enviado_data_local")
    enviado_data_local = (
        _parse_date(enviado_local_raw, f"prazos[{idx}].enviado_data_local")
        if enviado_local_raw is not None
        else None
    )

    revisao_raw = item.get("primeira_revisao_em")
    primeira_revisao_em = (
        _parse_datetime(revisao_raw, f"prazos[{idx}].primeira_revisao_em")
        if revisao_raw is not None
        else None
    )

    tempo_raw = item.get("tempo_preenchimento_s")
    tempo_s: float | None = None
    if tempo_raw is not None:
        if not isinstance(tempo_raw, (int, float)) or isinstance(tempo_raw, bool):
            raise ValueError(f"O campo 'prazos[{idx}].tempo_preenchimento_s' deve ser numérico.")
        if tempo_raw < 0:
            raise ValueError(
                f"O campo 'prazos[{idx}].tempo_preenchimento_s' não pode ser negativo."
            )
        tempo_s = float(tempo_raw)

    nivel_raw = item.get("nivel")
    if nivel_raw is not None and not isinstance(nivel_raw, str):
        raise ValueError(f"O campo 'prazos[{idx}].nivel' deve ser texto ou nulo.")

    pesq_id = item.get("pesquisador_id")
    pesq_nome = item.get("pesquisador_nome")
    if pesq_id is not None and not isinstance(pesq_id, str):
        raise ValueError(f"O campo 'prazos[{idx}].pesquisador_id' deve ser texto ou nulo.")
    if pesq_nome is not None and not isinstance(pesq_nome, str):
        raise ValueError(f"O campo 'prazos[{idx}].pesquisador_nome' deve ser texto ou nulo.")

    return {
        "pesquisador_id": pesq_id or "",
        "pesquisador_nome": pesq_nome or "Sem nome",
        "nivel": nivel_raw or "NAO_INFORMADO",
        "vencimento": vencimento,
        "status": status,
        "enviado_em": enviado_em,
        "enviado_data_local": enviado_data_local,
        "primeira_revisao_em": primeira_revisao_em,
        "tempo_preenchimento_s": tempo_s,
    }


def _validar_plano(item: object, idx: int) -> dict[str, Any]:
    if not isinstance(item, dict):
        raise ValueError(f"O item {idx} de 'planos' deve ser um objeto JSON.")

    status = item.get("status")
    if not isinstance(status, str) or not status.strip():
        raise ValueError(f"O campo 'planos[{idx}].status' é obrigatório e deve ser texto.")

    ultima_aba = item.get("ultima_aba")
    if ultima_aba is not None and (
        not isinstance(ultima_aba, int)
        or isinstance(ultima_aba, bool)
        or not (1 <= ultima_aba <= 6)
    ):
        raise ValueError(f"O campo 'planos[{idx}].ultima_aba' deve ser um inteiro entre 1 e 6.")

    atualizado_em = _parse_datetime(item.get("atualizado_em"), f"planos[{idx}].atualizado_em")
    if item.get("criado_em") is not None:
        _parse_datetime(item.get("criado_em"), f"planos[{idx}].criado_em")

    nivel_raw = item.get("nivel")
    if nivel_raw is not None and not isinstance(nivel_raw, str):
        raise ValueError(f"O campo 'planos[{idx}].nivel' deve ser texto ou nulo.")

    return {
        "status": status,
        "ultima_aba": ultima_aba,
        "atualizado_em": atualizado_em,
        "nivel": nivel_raw or "NAO_INFORMADO",
    }


def _resumo_prazos(
    prazos: list[dict[str, Any]],
    hoje: date,
    agora: datetime,
) -> dict[str, Any]:
    esperados = 0
    no_prazo = 0
    tempos_s: list[float] = []
    revisoes_h: list[float] = []
    pendentes_72h = 0

    for p in prazos:
        tem_relatorio = (
            p["status"] is not None
            or p["enviado_em"] is not None
            or p["enviado_data_local"] is not None
        )
        if p["vencimento"] < hoje or tem_relatorio:
            esperados += 1
            if (
                tem_relatorio
                and p["enviado_data_local"] is not None
                and p["enviado_data_local"] <= p["vencimento"]
            ):
                no_prazo += 1

        if p["tempo_preenchimento_s"] is not None:
            tempos_s.append(p["tempo_preenchimento_s"])

        enviado_em: datetime | None = p["enviado_em"]
        primeira_revisao_em: datetime | None = p["primeira_revisao_em"]
        if enviado_em is not None and primeira_revisao_em is not None:
            horas = max(0.0, (primeira_revisao_em - enviado_em).total_seconds() / 3600.0)
            revisoes_h.append(horas)
        elif (
            p["status"] == "SUBMITTED"
            and enviado_em is not None
            and primeira_revisao_em is None
            and (agora - enviado_em).total_seconds() > 72.0 * 3600.0
        ):
            pendentes_72h += 1

    pct_no_prazo = round((no_prazo / esperados) * 100.0, 1) if esperados > 0 else None
    mediana_tempo = _mediana(tempos_s)
    p75_tempo = _percentil_nearest_rank(tempos_s, 75.0)
    mediana_revisao = _mediana(revisoes_h)

    return {
        "esperados": esperados,
        "no_prazo": no_prazo,
        "pct_no_prazo": pct_no_prazo,
        "mediana_tempo_s": mediana_tempo,
        "p75_tempo_s": p75_tempo,
        "n_tempo": len(tempos_s),
        "mediana_revisao_h": mediana_revisao,
        "n_revisao": len(revisoes_h),
        "pendentes_72h": pendentes_72h,
    }


def _eh_parado_7d(plano: dict[str, Any], agora: datetime) -> bool:
    if plano["status"] != "DRAFT":
        return False
    atualizado_em: datetime = plano["atualizado_em"]
    return (agora - atualizado_em).total_seconds() >= 7.0 * 86400.0


def metricas_piloto(fatos: dict[str, Any]) -> dict[str, Any]:
    """Calcula as 4 métricas do piloto e os agrupamentos por nível e pesquisador."""
    if not isinstance(fatos, dict):
        raise ValueError("Os fatos do piloto devem ser um objeto JSON.")

    hoje = _parse_date(fatos.get("hoje"), "hoje")
    agora = _parse_datetime(fatos.get("agora"), "agora")

    prazos_raw = fatos.get("prazos")
    if not isinstance(prazos_raw, list):
        raise ValueError("O campo 'prazos' deve ser uma lista.")
    planos_raw = fatos.get("planos")
    if not isinstance(planos_raw, list):
        raise ValueError("O campo 'planos' deve ser uma lista.")

    prazos = [_validar_prazo(item, i) for i, item in enumerate(prazos_raw)]
    planos = [_validar_plano(item, i) for i, item in enumerate(planos_raw)]

    geral = _resumo_prazos(prazos, hoje, agora)

    total_planos = len(planos)
    parados_por_aba = {aba: 0 for aba in range(1, 7)}
    parados_total = 0
    for pl in planos:
        if _eh_parado_7d(pl, agora):
            parados_total += 1
            if pl["ultima_aba"] in parados_por_aba:
                parados_por_aba[pl["ultima_aba"]] += 1

    por_aba: list[dict[str, Any]] = []
    for aba in range(1, 7):
        qtd = parados_por_aba[aba]
        pct = round((qtd / total_planos) * 100.0, 1) if total_planos > 0 else None
        por_aba.append({"aba": aba, "parados": qtd, "pct": pct})

    pcts_abas = [item["pct"] for item in por_aba if item["pct"] is not None]
    max_desistencia = max(pcts_abas) if pcts_abas else None

    entregues_valor = geral["pct_no_prazo"]
    tempo_valor = geral["mediana_tempo_s"]
    revisao_valor = geral["mediana_revisao_h"]

    # Agrupamento por nível
    niveis_presentes = {p["nivel"] for p in prazos} | {pl["nivel"] for pl in planos}
    niveis_ordenados = [n for n in ORDEM_NIVEIS if n in niveis_presentes] + sorted(
        n for n in niveis_presentes if n not in ORDEM_NIVEIS
    )
    por_nivel: list[dict[str, Any]] = []
    for nivel in niveis_ordenados:
        prazos_n = [p for p in prazos if p["nivel"] == nivel]
        planos_n = [pl for pl in planos if pl["nivel"] == nivel]
        res_n = _resumo_prazos(prazos_n, hoje, agora)
        parados_n = sum(1 for pl in planos_n if _eh_parado_7d(pl, agora))
        por_nivel.append(
            {
                "nivel": nivel,
                "esperados": res_n["esperados"],
                "no_prazo": res_n["no_prazo"],
                "entregues_no_prazo_pct": res_n["pct_no_prazo"],
                "tempo_preenchimento_mediana_s": res_n["mediana_tempo_s"],
                "tempo_preenchimento_n": res_n["n_tempo"],
                "tempo_revisao_mediana_h": res_n["mediana_revisao_h"],
                "pendentes_72h": res_n["pendentes_72h"],
                "planos_criados": len(planos_n),
                "planos_parados_7d": parados_n,
            }
        )

    # Agrupamento por pesquisador
    grupos_pesq: dict[str, list[dict[str, Any]]] = {}
    for p in prazos:
        chave = p["pesquisador_id"] or p["pesquisador_nome"]
        grupos_pesq.setdefault(chave, []).append(p)

    por_pesquisador: list[dict[str, Any]] = []
    for itens in grupos_pesq.values():
        primeiro = itens[0]
        res_p = _resumo_prazos(itens, hoje, agora)
        por_pesquisador.append(
            {
                "pesquisador_id": primeiro["pesquisador_id"],
                "pesquisador_nome": primeiro["pesquisador_nome"],
                "nivel": primeiro["nivel"],
                "esperados": res_p["esperados"],
                "no_prazo": res_p["no_prazo"],
                "entregues_no_prazo_pct": res_p["pct_no_prazo"],
                "tempo_preenchimento_mediana_s": res_p["mediana_tempo_s"],
                "tempo_preenchimento_n": res_p["n_tempo"],
                "tempo_revisao_mediana_h": res_p["mediana_revisao_h"],
                "pendentes_72h": res_p["pendentes_72h"],
            }
        )
    por_pesquisador.sort(
        key=lambda r: (str(r["pesquisador_nome"]).casefold(), str(r["pesquisador_id"]))
    )

    return {
        "entregues_no_prazo": {
            "valor": entregues_valor,
            "meta": META_ENTREGUES_NO_PRAZO_PCT,
            "atingiu": (
                entregues_valor >= META_ENTREGUES_NO_PRAZO_PCT
                if entregues_valor is not None
                else None
            ),
            "n": geral["esperados"],
            "no_prazo": geral["no_prazo"],
        },
        "tempo_preenchimento": {
            "valor": tempo_valor,
            "p75": geral["p75_tempo_s"],
            "meta": META_TEMPO_PREENCHIMENTO_S,
            "atingiu": (
                tempo_valor <= META_TEMPO_PREENCHIMENTO_S if tempo_valor is not None else None
            ),
            "n": geral["n_tempo"],
        },
        "tempo_revisao": {
            "valor": revisao_valor,
            "meta": META_TEMPO_REVISAO_H,
            "atingiu": (
                revisao_valor <= META_TEMPO_REVISAO_H if revisao_valor is not None else None
            ),
            "n": geral["n_revisao"],
            "pendentes_72h": geral["pendentes_72h"],
        },
        "desistencia_cadastro": {
            "valor": max_desistencia,
            "meta": META_DESISTENCIA_ABA_PCT,
            "atingiu": (
                max_desistencia <= META_DESISTENCIA_ABA_PCT
                if max_desistencia is not None
                else None
            ),
            "n": total_planos,
            "parados_total": parados_total,
            "por_aba": por_aba,
        },
        "por_nivel": por_nivel,
        "por_pesquisador": por_pesquisador,
    }
