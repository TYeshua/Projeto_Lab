"""Gera o teste pgTAP de paridade entre engine/validacao.py e public.validate_plan_snapshot.

Uso: python scripts/gerar_teste_paridade.py
Lê engine/tests/fixtures/planos/*.json e escreve supabase/tests/004_validation_parity.test.sql.
O teste test_paridade_sql_atualizado (pytest) falha se o arquivo SQL estiver desatualizado.
"""

from __future__ import annotations

import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
PASTA_FIXTURES = RAIZ / "engine" / "tests" / "fixtures" / "planos"
ARQUIVO_SQL = RAIZ / "supabase" / "tests" / "004_validation_parity.test.sql"
DELIMITADOR = "$fx$"


def _literal(valor: object) -> str:
    texto = json.dumps(valor, ensure_ascii=False, sort_keys=True)
    if DELIMITADOR in texto:
        raise ValueError(f"A fixture contém o delimitador reservado {DELIMITADOR}.")
    return f"{DELIMITADOR}{texto}{DELIMITADOR}::jsonb"


def gerar_sql() -> str:
    """Monta o conteúdo do teste SQL a partir das fixtures, em ordem de nome de arquivo."""
    fixtures = sorted(PASTA_FIXTURES.glob("*.json"))
    linhas = [
        "-- GERADO por scripts/gerar_teste_paridade.py a partir de engine/tests/fixtures/planos.",
        "-- Não edite à mão: rode o script de novo depois de mudar as fixtures.",
        "begin;",
        "",
        "create extension if not exists pgtap with schema extensions;",
        "set local search_path = public, extensions;",
        "",
        f"select plan({len(fixtures)});",
        "",
    ]
    for caminho in fixtures:
        dados = json.loads(caminho.read_text(encoding="utf-8"))
        linhas.append(
            "select is(public.validate_plan_snapshot("
            f"{_literal(dados['plano'])}), {_literal(dados['erros_esperados'])}, "
            f"'Paridade Python x SQL: {dados['nome']}');"
        )
    linhas += ["", "select * from finish(true);", "rollback;", ""]
    return "\n".join(linhas)


def main() -> None:
    ARQUIVO_SQL.write_text(gerar_sql(), encoding="utf-8")
    print(f"Gerado {ARQUIVO_SQL.relative_to(RAIZ)}")


if __name__ == "__main__":
    main()
