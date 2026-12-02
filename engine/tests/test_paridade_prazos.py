"""Testes da geração determinística de paridade de prazos Python × SQL (T-ENG-1C-A1)."""

from __future__ import annotations

import importlib.util
from pathlib import Path
from typing import Protocol, cast


class _GeradorPrazosModulo(Protocol):
    ARQUIVO_SQL: Path
    TOTAL_CASOS: int

    def gerar_casos(self) -> list[dict[str, object]]: ...
    def gerar_sql(self) -> str: ...


def _carregar_gerador() -> _GeradorPrazosModulo:
    raiz = Path(__file__).resolve().parents[2]
    caminho = raiz / "scripts" / "gerar_teste_paridade_prazos.py"
    spec = importlib.util.spec_from_file_location("gerar_teste_paridade_prazos", caminho)
    assert spec is not None and spec.loader is not None
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return cast(_GeradorPrazosModulo, modulo)


def test_t_eng_1c_a1_paridade_prazos_reproduzivel_e_atualizada() -> None:
    """T-ENG-1C-A1: 400 casos reproduzíveis com semente fixa e arquivo pgTAP sincronizado."""
    gerador = _carregar_gerador()

    casos_1 = gerador.gerar_casos()
    casos_2 = gerador.gerar_casos()
    assert len(casos_1) == 400
    assert casos_1 == casos_2

    frequencias = {caso["frequencia"] for caso in casos_1}
    assert frequencias == {"WEEKLY", "BIWEEKLY", "MONTHLY"}

    cortes_semanais = {caso["corte"] for caso in casos_1 if caso["frequencia"] == "WEEKLY"}
    cortes_quinzenais = {caso["corte"] for caso in casos_1 if caso["frequencia"] == "BIWEEKLY"}
    cortes_mensais = {caso["corte"] for caso in casos_1 if caso["frequencia"] == "MONTHLY"}
    assert cortes_semanais == set(range(7))
    assert cortes_quinzenais == set(range(7))
    assert cortes_mensais == set(range(1, 29))

    sql_esperado = gerador.gerar_sql()
    assert gerador.ARQUIVO_SQL.exists(), "Rode python scripts/gerar_teste_paridade_prazos.py."
    assert gerador.ARQUIVO_SQL.read_text(encoding="utf-8") == sql_esperado
