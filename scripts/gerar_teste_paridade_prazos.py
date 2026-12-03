"""Gera o teste pgTAP de paridade entre engine/prazos.py e public.generate_plan_slots.

Uso: python scripts/gerar_teste_paridade_prazos.py
Gera 400 casos aleatórios com semente fixa (3 frequências, todos os dias de corte e vigências
de 1 dia a 2 anos) e escreve supabase/tests/008_slots_parity.test.sql.
O teste T-ENG-1C-A1 (pytest) falha se a geração não for reproduzível ou se o arquivo SQL
estiver desatualizado.
"""

from __future__ import annotations

import json
import random
import sys
from datetime import date, timedelta
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
if str(RAIZ / "engine") not in sys.path:
    sys.path.insert(0, str(RAIZ / "engine"))

from engine.prazos import gerar_slots  # noqa: E402

ARQUIVO_SQL = RAIZ / "supabase" / "tests" / "008_slots_parity.test.sql"
SEMENTE = 20261204
TOTAL_CASOS = 400
DELIMITADOR = "$sl$"
FREQUENCIAS: tuple[str, str, str] = ("WEEKLY", "BIWEEKLY", "MONTHLY")


def gerar_casos(semente: int = SEMENTE, total: int = TOTAL_CASOS) -> list[dict[str, object]]:
    """Gera casos determinísticos cobrindo todas as frequências, dias de corte e vigências."""
    rng = random.Random(semente)
    base = date(2024, 1, 1)
    casos: list[dict[str, object]] = []

    # Garante cobertura de todos os dias de corte (0..6 em WEEKLY/BIWEEKLY e 1..28 em MONTHLY).
    obrigatorios: list[tuple[str, int]] = []
    for freq in ("WEEKLY", "BIWEEKLY"):
        for corte in range(7):
            obrigatorios.append((freq, corte))
    for corte in range(1, 29):
        obrigatorios.append(("MONTHLY", corte))

    for i in range(total):
        if i < len(obrigatorios):
            freq, corte = obrigatorios[i]
        else:
            freq = FREQUENCIAS[i % 3]
            corte = rng.randint(1, 28) if freq == "MONTHLY" else rng.randint(0, 6)

        offset_inicio = rng.randint(0, 1460)  # 2024..2027 (inclui ano bissexto 2024)
        duracao = 0 if i % 40 == 0 else rng.randint(0, 730)  # 1 dia (0) até ~2 anos (730)
        inicio = base + timedelta(days=offset_inicio)
        fim = inicio + timedelta(days=duracao)
        slots = [
            {
                "period_start": s.period_start.isoformat(),
                "period_end": s.period_end.isoformat(),
                "due_date": s.due_date.isoformat(),
            }
            for s in gerar_slots(inicio, fim, freq, corte)
        ]
        casos.append(
            {
                "indice": i + 1,
                "inicio": inicio.isoformat(),
                "fim": fim.isoformat(),
                "frequencia": freq,
                "corte": corte,
                "esperado": slots,
            }
        )

    return casos


def _literal_jsonb(valor: object) -> str:
    texto = json.dumps(valor, ensure_ascii=False, separators=(",", ":"))
    if DELIMITADOR in texto:
        raise ValueError(f"O JSON contém o delimitador reservado {DELIMITADOR}.")
    return f"{DELIMITADOR}{texto}{DELIMITADOR}::jsonb"


def gerar_sql(semente: int = SEMENTE, total: int = TOTAL_CASOS) -> str:
    """Monta o teste pgTAP com os 400 casos de paridade Python × SQL."""
    casos = gerar_casos(semente=semente, total=total)
    linhas = [
        "-- GERADO por scripts/gerar_teste_paridade_prazos.py (semente fixa 20261204, 400 casos).",
        "-- Não edite à mão: rode o script de novo depois de mudar engine/engine/prazos.py.",
        "begin;",
        "",
        "create extension if not exists pgtap with schema extensions;",
        "set local search_path = public, extensions;",
        "",
        f"select plan({len(casos)});",
        "",
    ]
    for caso in casos:
        idx = caso["indice"]
        inicio = caso["inicio"]
        fim = caso["fim"]
        freq = caso["frequencia"]
        corte = caso["corte"]
        esperado = _literal_jsonb(caso["esperado"])
        linhas.append(
            "select is("
            "(select coalesce(jsonb_agg(jsonb_build_object("
            "'period_start', period_start, 'period_end', period_end, 'due_date', due_date"
            ")), '[]'::jsonb) "
            f"from public.generate_plan_slots('{inicio}'::date, '{fim}'::date, "
            f"'{freq}'::public.report_frequency, {corte}::smallint)), "
            f"{esperado}, "
            f"'T-DB-1C-A5 caso {idx:03d}: {freq} corte {corte} ({inicio}..{fim})');"
        )
    linhas += ["", "select * from finish(true);", "rollback;", ""]
    return "\n".join(linhas)


def main() -> None:
    ARQUIVO_SQL.write_text(gerar_sql(), encoding="utf-8")
    print(f"Gerado {ARQUIVO_SQL.relative_to(RAIZ)} ({TOTAL_CASOS} casos)")


if __name__ == "__main__":
    main()
