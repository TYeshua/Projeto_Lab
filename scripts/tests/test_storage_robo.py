"""Testes unitários das funções puras de scripts/storage_robo.py (T-SCR-1C-C1)."""

from __future__ import annotations

import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

ROOT_SCRIPTS = Path(__file__).resolve().parents[1]
if str(ROOT_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(ROOT_SCRIPTS))

from storage_robo import (  # noqa: E402
    LIMITE_BANCO_BYTES,
    LIMITE_BUCKET_BYTES,
    ObjetoStorage,
    calcular_uso,
    montar_manifesto,
    selecionar_orfas,
)


def test_t_scr_1c_c1_selecao_de_orfas_regras_e_limite_200() -> None:
    """Objeto citado nunca entra; 6 dias não entra; 8 dias entra; limite de 200 respeitado."""
    agora = datetime(2026, 12, 15, 12, 0, 0, tzinfo=UTC)

    citado_antigo = ObjetoStorage(
        name="plano1/slot1/citada.webp",
        size=40_000,
        created_at=agora - timedelta(days=30),
    )
    orfa_6_dias = ObjetoStorage(
        name="plano1/slot1/recente-6d.webp",
        size=45_000,
        created_at=agora - timedelta(days=6),
    )
    orfa_8_dias = ObjetoStorage(
        name="plano1/slot1/velha-8d.webp",
        size=50_000,
        created_at=agora - timedelta(days=8),
    )

    extras_antigas = [
        ObjetoStorage(
            name=f"plano2/slot1/orfa-{i:03d}.webp",
            size=10_000,
            created_at=agora - timedelta(days=10, minutes=i),
        )
        for i in range(250)
    ]

    todos = [citado_antigo, orfa_6_dias, orfa_8_dias, *extras_antigas]
    citados = {citado_antigo.name}

    # Sem limite apertado: verifica regras de citação e janela de 7 dias
    base = selecionar_orfas([citado_antigo, orfa_6_dias, orfa_8_dias], citados, agora)
    assert [o.name for o in base] == ["plano1/slot1/velha-8d.webp"]

    # Com 251 órfãs elegíveis: limite padrão de 200 respeitado e objeto citado ausente
    limitadas = selecionar_orfas(todos, citados, agora)
    assert len(limitadas) == 200
    nomes = {o.name for o in limitadas}
    assert citado_antigo.name not in nomes
    assert orfa_6_dias.name not in nomes


def test_t_scr_1c_c1_manifesto_correto() -> None:
    """Manifesto lista nome, tamanho, data e soma exata de bytes."""
    dt1 = datetime(2026, 12, 10, 10, 0, 0, tzinfo=UTC)
    dt2 = datetime(2026, 12, 11, 14, 30, 0, tzinfo=UTC)
    objetos = [
        ObjetoStorage(name="b/foto2.webp", size=80_000, created_at=dt2),
        ObjetoStorage(name="a/foto1.webp", size=60_000, created_at=dt1),
    ]
    manifesto = montar_manifesto(objetos, desde="2026-12-07", gerado_em=dt2)
    assert manifesto["desde"] == "2026-12-07"
    assert manifesto["total"] == 2
    assert manifesto["total_bytes"] == 140_000
    assert manifesto["objetos"] == [
        {"name": "a/foto1.webp", "size": 60_000, "created_at": "2026-12-10T10:00:00+00:00"},
        {"name": "b/foto2.webp", "size": 80_000, "created_at": "2026-12-11T14:30:00+00:00"},
    ]


def test_t_scr_1c_c1_percentual_uso_e_codigo_saida_69_70_71() -> None:
    """Percentual de uso e código de saída corretos em 69%, 70% e 71%."""
    u69 = calcular_uso(int(LIMITE_BANCO_BYTES * 0.69), int(LIMITE_BUCKET_BYTES * 0.50))
    assert u69["banco_pct"] == 69.0
    assert u69["alerta"] is False
    assert u69["exit_code"] == 0

    u70 = calcular_uso(int(LIMITE_BANCO_BYTES * 0.70), int(LIMITE_BUCKET_BYTES * 0.70))
    assert u70["banco_pct"] == 70.0
    assert u70["bucket_pct"] == 70.0
    assert u70["alerta"] is False
    assert u70["exit_code"] == 0

    u71_banco = calcular_uso(int(LIMITE_BANCO_BYTES * 0.71), 0)
    assert u71_banco["banco_pct"] == 71.0
    assert u71_banco["alerta"] is True
    assert u71_banco["exit_code"] == 1

    u71_bucket = calcular_uso(0, int(LIMITE_BUCKET_BYTES * 0.71))
    assert u71_bucket["bucket_pct"] == 71.0
    assert u71_bucket["alerta"] is True
    assert u71_bucket["exit_code"] == 1
