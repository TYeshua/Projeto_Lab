"""Testes das métricas do piloto (T-ENG-1C-B1 a B5)."""

from __future__ import annotations

from typing import Any

import pytest

from engine.api import metricas_piloto as api_metricas_piloto
from engine.piloto import metricas_piloto


def _prazo(
    *,
    pesquisador_id: str = "u1",
    pesquisador_nome: str = "Ana",
    nivel: str | None = "IC",
    vencimento: str = "2026-12-01",
    status: str | None = None,
    enviado_em: str | None = None,
    enviado_data_local: str | None = None,
    primeira_revisao_em: str | None = None,
    tempo_preenchimento_s: int | None = None,
) -> dict[str, Any]:
    return {
        "pesquisador_id": pesquisador_id,
        "pesquisador_nome": pesquisador_nome,
        "nivel": nivel,
        "vencimento": vencimento,
        "status": status,
        "enviado_em": enviado_em,
        "enviado_data_local": enviado_data_local,
        "primeira_revisao_em": primeira_revisao_em,
        "tempo_preenchimento_s": tempo_preenchimento_s,
    }


def test_t_eng_1c_b1_entregues_no_prazo_regras_exatas() -> None:
    """No dia conta, no seguinte não, SCOPE_ALERT conta, futuro sem envio fica fora."""
    fatos = {
        "hoje": "2026-12-10",
        "agora": "2026-12-10T15:00:00Z",
        "prazos": [
            # Entregue exatamente no dia do vencimento -> no prazo
            _prazo(
                vencimento="2026-12-05",
                status="VALIDATED",
                enviado_em="2026-12-05T20:00:00Z",
                enviado_data_local="2026-12-05",
            ),
            # Entregue no dia seguinte -> fora do prazo
            _prazo(
                vencimento="2026-12-05",
                status="VALIDATED",
                enviado_em="2026-12-06T12:00:00Z",
                enviado_data_local="2026-12-06",
            ),
            # SCOPE_ALERT entregue antes do vencimento -> conta como entregue no prazo
            _prazo(
                vencimento="2026-12-08",
                status="SCOPE_ALERT",
                enviado_em="2026-12-07T14:00:00Z",
                enviado_data_local="2026-12-07",
            ),
            # Prazo futuro já entregue antecipadamente -> entra nos esperados e no prazo
            _prazo(
                vencimento="2026-12-20",
                status="SUBMITTED",
                enviado_em="2026-12-10T10:00:00Z",
                enviado_data_local="2026-12-10",
            ),
            # Prazo futuro SEM relatório -> fica fora dos esperados
            _prazo(vencimento="2026-12-25"),
            # Prazo vencendo HOJE sem relatório -> ainda não venceu (< hoje), fica fora
            _prazo(vencimento="2026-12-10"),
        ],
        "planos": [],
    }
    res = metricas_piloto(fatos)
    entregues = res["entregues_no_prazo"]
    assert entregues["n"] == 4
    assert entregues["no_prazo"] == 3
    assert entregues["valor"] == 75.0
    assert entregues["atingiu"] is False


def test_t_eng_1c_b2_mediana_par_impar_p75_nulos_e_vazio() -> None:
    """Mediana par, ímpar, percentil 75 nearest-rank, nulos e lista vazia."""
    # Lista vazia -> null sem dividir por zero
    vazio = metricas_piloto(
        {"hoje": "2026-12-10", "agora": "2026-12-10T12:00:00Z", "prazos": [], "planos": []}
    )
    assert vazio["entregues_no_prazo"]["valor"] is None
    assert vazio["entregues_no_prazo"]["atingiu"] is None
    assert vazio["tempo_preenchimento"]["valor"] is None
    assert vazio["tempo_preenchimento"]["p75"] is None
    assert vazio["tempo_revisao"]["valor"] is None
    assert vazio["desistencia_cadastro"]["valor"] is None

    # 4 valores (60, 120, 180, 300) + nulos -> mediana 150.0, p75 = índice 2 = 180.0
    par = metricas_piloto(
        {
            "hoje": "2026-12-10",
            "agora": "2026-12-10T12:00:00Z",
            "prazos": [
                _prazo(tempo_preenchimento_s=300),
                _prazo(tempo_preenchimento_s=None),
                _prazo(tempo_preenchimento_s=60),
                _prazo(tempo_preenchimento_s=180),
                _prazo(tempo_preenchimento_s=120),
            ],
            "planos": [],
        }
    )
    assert par["tempo_preenchimento"]["n"] == 4
    assert par["tempo_preenchimento"]["valor"] == 150.0
    assert par["tempo_preenchimento"]["p75"] == 180.0
    assert par["tempo_preenchimento"]["atingiu"] is True

    # 5 valores (100, 150, 200, 250, 400) -> mediana 200.0, p75 = índice 3 = 250.0
    impar = metricas_piloto(
        {
            "hoje": "2026-12-10",
            "agora": "2026-12-10T12:00:00Z",
            "prazos": [_prazo(tempo_preenchimento_s=v) for v in (400, 100, 250, 150, 200)],
            "planos": [],
        }
    )
    assert impar["tempo_preenchimento"]["valor"] == 200.0
    assert impar["tempo_preenchimento"]["p75"] == 250.0
    assert impar["tempo_preenchimento"]["atingiu"] is False


def test_t_eng_1c_b3_tempo_revisao_e_pendentes_72h() -> None:
    """Mediana em horas e contagem de SUBMITTED sem revisão há mais de 72 h."""
    fatos = {
        "hoje": "2026-12-10",
        "agora": "2026-12-10T12:00:00Z",
        "prazos": [
            _prazo(
                status="VALIDATED",
                enviado_em="2026-12-01T12:00:00Z",
                enviado_data_local="2026-12-01",
                primeira_revisao_em="2026-12-02T12:00:00Z",
            ),
            _prazo(
                status="NEEDS_ADJUSTMENT",
                enviado_em="2026-12-03T12:00:00Z",
                enviado_data_local="2026-12-03",
                primeira_revisao_em="2026-12-05T12:00:00Z",
            ),
            # Pendente há 73h (> 72h) -> entra em pendentes_72h
            _prazo(
                status="SUBMITTED",
                enviado_em="2026-12-07T11:00:00Z",
                enviado_data_local="2026-12-07",
            ),
            # Pendente há exatamente 72h -> não ultrapassou 72h
            _prazo(
                status="SUBMITTED",
                enviado_em="2026-12-07T12:00:00Z",
                enviado_data_local="2026-12-07",
            ),
            # SCOPE_ALERT sem revisão não conta como SUBMITTED pendente
            _prazo(
                status="SCOPE_ALERT",
                enviado_em="2026-12-05T00:00:00Z",
                enviado_data_local="2026-12-05",
            ),
        ],
        "planos": [],
    }
    res = metricas_piloto(fatos)
    assert res["tempo_revisao"]["n"] == 2
    assert res["tempo_revisao"]["valor"] == 36.0
    assert res["tempo_revisao"]["atingiu"] is True
    assert res["tempo_revisao"]["pendentes_72h"] == 1


def test_t_eng_1c_b4_desistencia_6_vs_7_dias_e_agrupamento_por_nivel() -> None:
    """DRAFT há 6 dias não conta; há 7 dias conta; agrupa por nível e pesquisador."""
    fatos = {
        "hoje": "2026-12-10",
        "agora": "2026-12-10T12:00:00Z",
        "prazos": [
            _prazo(
                pesquisador_id="u1",
                pesquisador_nome="Bianca IC",
                nivel="IC",
                vencimento="2026-12-05",
                status="VALIDATED",
                enviado_em="2026-12-05T10:00:00Z",
                enviado_data_local="2026-12-05",
                tempo_preenchimento_s=110,
            ),
            _prazo(
                pesquisador_id="u2",
                pesquisador_nome="Carlos Mestrado",
                nivel="MESTRADO",
                vencimento="2026-12-05",
                status=None,
            ),
        ],
        "planos": [
            # DRAFT há 6 dias -> NÃO conta como parado
            {
                "status": "DRAFT",
                "ultima_aba": 2,
                "nivel": "IC",
                "criado_em": "2026-12-01T12:00:00Z",
                "atualizado_em": "2026-12-04T12:00:01Z",
            },
            # DRAFT há exatos 7 dias na aba 3 -> CONTA (1 de 4 = 25% > 20%)
            {
                "status": "DRAFT",
                "ultima_aba": 3,
                "nivel": "IC",
                "criado_em": "2026-12-01T12:00:00Z",
                "atualizado_em": "2026-12-03T12:00:00Z",
            },
            # APPROVED há 20 dias -> não é DRAFT
            {
                "status": "APPROVED",
                "ultima_aba": 6,
                "nivel": "MESTRADO",
                "criado_em": "2026-11-15T12:00:00Z",
                "atualizado_em": "2026-11-20T12:00:00Z",
            },
            {
                "status": "APPROVED",
                "ultima_aba": 6,
                "nivel": "MESTRADO",
                "criado_em": "2026-11-16T12:00:00Z",
                "atualizado_em": "2026-11-21T12:00:00Z",
            },
        ],
    }
    res = metricas_piloto(fatos)
    desist = res["desistencia_cadastro"]
    assert desist["n"] == 4
    assert desist["parados_total"] == 1
    assert desist["valor"] == 25.0
    assert desist["atingiu"] is False
    aba3 = next(a for a in desist["por_aba"] if a["aba"] == 3)
    aba2 = next(a for a in desist["por_aba"] if a["aba"] == 2)
    assert aba3 == {"aba": 3, "parados": 1, "pct": 25.0}
    assert aba2 == {"aba": 2, "parados": 0, "pct": 0.0}

    niveis = {item["nivel"]: item for item in res["por_nivel"]}
    assert niveis["IC"]["entregues_no_prazo_pct"] == 100.0
    assert niveis["IC"]["planos_parados_7d"] == 1
    assert niveis["MESTRADO"]["entregues_no_prazo_pct"] == 0.0
    assert niveis["MESTRADO"]["planos_criados"] == 2
    assert len(res["por_pesquisador"]) == 2
    assert res["por_pesquisador"][0]["pesquisador_nome"] == "Bianca IC"


@pytest.mark.parametrize(
    "payload",
    [
        "nao-eh-objeto",
        {"hoje": "invalida", "agora": "2026-12-10T12:00:00Z", "prazos": [], "planos": []},
        {"hoje": "2026-12-10", "agora": "ruim", "prazos": [], "planos": []},
        {"hoje": "2026-12-10", "agora": "2026-12-10T12:00:00Z", "prazos": "nao", "planos": []},
        {"hoje": "2026-12-10", "agora": "2026-12-10T12:00:00Z", "prazos": [], "planos": "nao"},
        {
            "hoje": "2026-12-10",
            "agora": "2026-12-10T12:00:00Z",
            "prazos": [{"vencimento": "2026-12-05", "tempo_preenchimento_s": -5}],
            "planos": [],
        },
        {
            "hoje": "2026-12-10",
            "agora": "2026-12-10T12:00:00Z",
            "prazos": [],
            "planos": [
                {"status": "DRAFT", "ultima_aba": 9, "atualizado_em": "2026-12-01T12:00:00Z"}
            ],
        },
    ],
)
def test_t_eng_1c_b5_entrada_malformada_recusada_em_portugues(payload: Any) -> None:
    """Entrada malformada é recusada com erro em português via API JSON."""
    res = api_metricas_piloto(payload)
    assert "erro" in res
    assert res["erro"]["tipo"] == "ValueError"
    assert isinstance(res["erro"]["mensagem"], str) and len(res["erro"]["mensagem"]) >= 10
