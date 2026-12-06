"""Testes da validação do Plano de Trabalho (Fase 1A) e da paridade com o SQL."""

from __future__ import annotations

import copy
import importlib.util
import json
from datetime import date
from pathlib import Path
from typing import Any

import pytest

from engine import api
from engine.validacao import total_meses, validar_plano

RAIZ_REPO = Path(__file__).resolve().parents[2]
PASTA_FIXTURES = Path(__file__).resolve().parent / "fixtures" / "planos"
SCRIPT_PARIDADE = RAIZ_REPO / "scripts" / "gerar_teste_paridade.py"
SQL_PARIDADE = RAIZ_REPO / "supabase" / "tests" / "004_validation_parity.test.sql"


def _fixture(nome: str) -> dict[str, Any]:
    texto = (PASTA_FIXTURES / f"{nome}.json").read_text(encoding="utf-8")
    dados: dict[str, Any] = json.loads(texto)
    return dados


def _plano_completo() -> dict[str, Any]:
    plano: dict[str, Any] = copy.deepcopy(_fixture("01_completo")["plano"])
    return plano


def _campos_erro(plano: dict[str, Any]) -> list[tuple[int, str]]:
    return [(e["aba"], e["campo"]) for e in validar_plano(plano)["erros"]]


def test_t_eng_1a_01_datas_obrigatorias() -> None:
    plano = _plano_completo()
    plano["start_date"] = None
    plano["end_date"] = ""
    assert _campos_erro(plano)[:2] == [(1, "start_date"), (1, "end_date")]


def test_t_eng_1a_02_termino_posterior_ao_inicio() -> None:
    plano = _plano_completo()
    plano["end_date"] = "2026-08-01"
    assert (1, "end_date") in _campos_erro(plano)


def test_t_eng_1a_03_limite_de_48_meses() -> None:
    plano = _plano_completo()
    plano["end_date"] = "2030-08-31"  # 48 meses: permitido
    assert _campos_erro(plano) == []
    plano["end_date"] = "2030-09-30"  # 49 meses
    mensagens = [e["mensagem"] for e in validar_plano(plano)["erros"]]
    assert mensagens == ["A vigência não pode passar de 48 meses."]


def test_t_eng_1a_04_titulo_e_resumo() -> None:
    plano = _plano_completo()
    plano["title"] = "  Nove car  "  # 9 caracteres depois do trim de espaços
    plano["summary"] = "   "
    assert _campos_erro(plano) == [(2, "title"), (2, "summary")]
    plano["title"] = "Dez caract"
    plano["summary"] = "ok"
    assert _campos_erro(plano) == []


def test_t_eng_1a_05_objetivos() -> None:
    plano = _plano_completo()
    plano["general_objective"] = None
    plano["objectives"] = []
    assert _campos_erro(plano) == [
        (3, "general_objective"),
        (3, "objectives"),
        (3, "expected_results"),
    ]


def test_t_eng_1a_06_etapas() -> None:
    plano = _plano_completo()
    plano["steps"] = []
    assert _campos_erro(plano) == [(4, "steps")]


def test_t_eng_1a_07_atividade_obrigatoria() -> None:
    plano = _plano_completo()
    plano["activities"] = []
    assert _campos_erro(plano) == [(5, "activities")]


def test_t_eng_1a_08_atividade_alem_da_vigencia() -> None:
    plano = _plano_completo()
    plano["activities"][0]["end_month"] = 13
    erros = validar_plano(plano)["erros"]
    assert erros == [
        {
            "aba": 5,
            "campo": "activities",
            "mensagem": 'A atividade "Leitura dirigida" termina depois do fim da vigência '
            "(mês 13 de 12).",
        }
    ]


def test_t_eng_1a_09_avisos() -> None:
    plano = _plano_completo()
    plano["introduction"] = ""
    plano["justification"] = None
    plano["references"] = []
    plano["objectives"].append(
        {"id": "o3", "type": "SPECIFIC_OBJECTIVE", "description": "x" * 70, "position": 3}
    )
    plano["steps"].append({"id": "s2", "objective_id": "o1", "title": "Etapa vazia", "position": 2})
    plano["activities"][0]["end_month"] = 4
    plano["activities"].append(
        {"id": "a2", "step_id": "s1", "title": "Fim", "start_month": 9, "end_month": 12,
         "position": 2}
    )
    resultado = validar_plano(plano)
    assert resultado["erros"] == []
    assert [a["mensagem"] for a in resultado["avisos"]] == [
        "A introdução está vazia.",
        "A justificativa está vazia.",
        'O objetivo específico "' + "x" * 60 + '…" não tem nenhuma etapa ligada.',
        'A etapa "Etapa vazia" não tem nenhuma atividade.',
        "Meses sem atividade: 5, 6, 7, 8",
        "Nenhuma referência cadastrada.",
    ]
    assert [a["aba"] for a in resultado["avisos"]] == [2, 2, 4, 5, 5, 6]


def test_t_eng_1a_10_completude() -> None:
    assert validar_plano({})["completude"] == 0.0
    cinco_itens = {
        "title": "Título suficiente",
        "summary": "Resumo",
        "introduction": "Introdução",
        "justification": "Justificativa",
        "general_objective": "Objetivo",
    }
    assert validar_plano(cinco_itens)["completude"] == 45.5
    assert validar_plano(_plano_completo())["completude"] == 100.0
    com_atividade_fora = _plano_completo()
    com_atividade_fora["activities"][0]["end_month"] = 20
    assert validar_plano(com_atividade_fora)["completude"] == 90.9


def test_t_eng_1a_11_total_meses() -> None:
    assert total_meses(date(2026, 9, 1), date(2027, 8, 31)) == 12
    assert total_meses(date(2026, 9, 15), date(2026, 9, 20)) == 1
    assert total_meses(date(2027, 1, 1), date(2026, 9, 1)) is None
    assert total_meses(None, date(2026, 9, 1)) is None
    assert validar_plano(_plano_completo())["total_meses"] == 12


def test_t_eng_1a_12_api_formato_json() -> None:
    resultado = api.validar_plano(_plano_completo())
    assert set(resultado) == {"erros", "avisos", "total_meses", "completude"}
    assert json.loads(json.dumps(resultado)) == resultado
    assert api.validar_plano("texto")["erro"]["tipo"] == "ValueError"  # type: ignore[arg-type]
    invalido = _plano_completo()
    invalido["start_date"] = "2026-13-01"
    assert "Data inválida" in api.validar_plano(invalido)["erro"]["mensagem"]


@pytest.mark.parametrize(
    "plano_invalido",
    [
        {"title": 123},
        {"objectives": "não é lista"},
        {"start_date": 20260901},
        {"start_date": "2026-09-01", "end_date": "2026-12-31", "activities": [{"end_month": "3"}]},
    ],
)
def test_validacao_entradas_invalidas(plano_invalido: dict[str, Any]) -> None:
    with pytest.raises(ValueError):
        validar_plano(plano_invalido)


def test_validacao_exige_dict() -> None:
    with pytest.raises(ValueError):
        validar_plano([])  # type: ignore[arg-type]


@pytest.mark.parametrize("caminho", sorted(PASTA_FIXTURES.glob("*.json")), ids=lambda p: p.stem)
def test_paridade_fixtures_python(caminho: Path) -> None:
    """Os erros do Python batem com os esperados (os mesmos que o SQL deve devolver)."""
    dados = json.loads(caminho.read_text(encoding="utf-8"))
    assert validar_plano(dados["plano"])["erros"] == dados["erros_esperados"]


def test_paridade_sql_atualizado() -> None:
    """O teste pgTAP de paridade foi gerado a partir das fixtures atuais."""
    spec = importlib.util.spec_from_file_location("gerar_teste_paridade", SCRIPT_PARIDADE)
    assert spec is not None and spec.loader is not None
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    assert SQL_PARIDADE.read_text(encoding="utf-8") == modulo.gerar_sql()


def test_t_eng_2a_b_aviso_de_dependencia_fora_de_ordem() -> None:
    """Fase 2A (Bloco B): sucessora que começa antes do fim da predecessora (FS) gera aviso."""
    plano = _plano_completo()
    plano["activities"] = [
        {
            **plano["activities"][0],
            "id": "x1",
            "title": "Coleta",
            "position": 1,
            "start_date": "2026-09-01",
            "end_date": "2026-11-30",
        },
        {
            **plano["activities"][0],
            "id": "x2",
            "title": "Análise",
            "position": 2,
            "start_date": "2026-11-01",
            "end_date": "2026-12-31",
        },
    ]
    plano["dependencies"] = [
        {"id": "d1", "predecessor_id": "x1", "successor_id": "x2", "kind": "FS"},
        {"id": "d2", "predecessor_id": "x1", "successor_id": "x2", "kind": "SS"},
        {"id": "d3", "predecessor_id": "x1", "successor_id": "nao-existe", "kind": "FS"},
    ]
    resultado = validar_plano(plano)
    assert resultado["erros"] == []
    assert {
        "aba": 5,
        "campo": "dependencies",
        "mensagem": 'A atividade "Análise" começa antes do fim de "Coleta", da qual depende.',
    } in resultado["avisos"]
    assert sum(1 for a in resultado["avisos"] if a["campo"] == "dependencies") == 1
