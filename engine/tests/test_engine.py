"""Suíte completa de testes de unidade e propriedades (stdlib) do pacote engine e notificar.py."""

from __future__ import annotations

import ast
import random
import subprocess
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest

from engine import __version__, api
from engine.aderencia import Atividade, Limites, mes_atual, planejado_ate, realizado, semaforo
from engine.prazos import Slot, contar_silencio, gerar_slots

RAIZ_REPO = Path(__file__).resolve().parents[2]
PASTA_ENGINE = RAIZ_REPO / "engine" / "engine"
SCRIPT_NOTIFICAR = RAIZ_REPO / "scripts" / "notificar.py"
FIXTURE_EXEMPLO = RAIZ_REPO / "scripts" / "fixtures" / "pesquisadores_exemplo.json"


def test_t_eng_01_slots_weekly_setembro_2026() -> None:
    """T-ENG-01: WEEKLY de 2026-09-01 a 2026-09-30 (sexta) gera 4 slots com fusão no fim."""
    resultado = gerar_slots(date(2026, 9, 1), date(2026, 9, 30), "WEEKLY", 4)
    esperado = [
        Slot(date(2026, 9, 1), date(2026, 9, 6), date(2026, 9, 4)),
        Slot(date(2026, 9, 7), date(2026, 9, 13), date(2026, 9, 11)),
        Slot(date(2026, 9, 14), date(2026, 9, 20), date(2026, 9, 18)),
        Slot(date(2026, 9, 21), date(2026, 9, 30), date(2026, 9, 25)),
    ]
    assert resultado == esperado


def test_t_eng_1b_01_fusao_no_inicio_tres_frequencias() -> None:
    """T-ENG-1B-01: fusão do primeiro período curto em WEEKLY, BIWEEKLY e MONTHLY."""
    # WEEKLY: início na sexta 2026-09-04 (3 dias < 4) -> funde com semana 09-07..09-13 (vence 09-11)
    semanal = gerar_slots(date(2026, 9, 4), date(2026, 9, 20), "WEEKLY", 4)
    assert semanal == [
        Slot(date(2026, 9, 4), date(2026, 9, 13), date(2026, 9, 11)),
        Slot(date(2026, 9, 14), date(2026, 9, 20), date(2026, 9, 18)),
    ]

    # BIWEEKLY ancora na segunda de inicio: primeiro bloco tem sempre >= 8 dias (não funde)
    quinzenal = gerar_slots(date(2026, 9, 13), date(2026, 9, 27), "BIWEEKLY", 4)
    assert quinzenal == [
        Slot(date(2026, 9, 13), date(2026, 9, 20), date(2026, 9, 18)),
        Slot(date(2026, 9, 21), date(2026, 9, 27), date(2026, 9, 27)),
    ]

    # MONTHLY: setembro tem 30d (limite < 15); início 09-20 (11d < 15) -> funde com outubro
    mensal = gerar_slots(date(2026, 9, 20), date(2026, 11, 30), "MONTHLY", 10)
    assert mensal == [
        Slot(date(2026, 9, 20), date(2026, 10, 31), date(2026, 10, 10)),
        Slot(date(2026, 11, 1), date(2026, 11, 30), date(2026, 11, 10)),
    ]


def test_t_eng_1b_02_fusao_no_fim_tres_frequencias() -> None:
    """T-ENG-1B-02: fusão do último período curto em WEEKLY, BIWEEKLY e MONTHLY."""
    # WEEKLY: termina na quarta 2026-09-16 (3 dias < 4) -> funde no anterior
    semanal = gerar_slots(date(2026, 9, 7), date(2026, 9, 16), "WEEKLY", 4)
    assert semanal == [
        Slot(date(2026, 9, 7), date(2026, 9, 16), date(2026, 9, 11)),
    ]

    # BIWEEKLY: bloco 1 (09-07..09-20, 14d), bloco 2 (09-21..09-25, 5d < 7) -> funde no anterior
    quinzenal = gerar_slots(date(2026, 9, 7), date(2026, 9, 25), "BIWEEKLY", 4)
    assert quinzenal == [
        Slot(date(2026, 9, 7), date(2026, 9, 25), date(2026, 9, 18)),
    ]

    # MONTHLY: outubro tem 31 dias (limite 31 // 2 = 15); fim em 2026-10-14 (14 dias < 15) -> funde
    mensal = gerar_slots(date(2026, 9, 1), date(2026, 10, 14), "MONTHLY", 10)
    assert mensal == [
        Slot(date(2026, 9, 1), date(2026, 10, 14), date(2026, 9, 10)),
    ]
    # Com 15 dias em outubro (31 // 2 = 15), NÃO funde
    mensal_fronteira = gerar_slots(date(2026, 9, 1), date(2026, 10, 15), "MONTHLY", 10)
    assert len(mensal_fronteira) == 2


def test_t_eng_1b_03_fusao_nas_duas_pontas() -> None:
    """T-ENG-1B-03: fusão simultânea no início e no fim em todas as frequências."""
    # WEEKLY: 09-05..09-06 (2d) + 09-07..09-13 (7d, vence 09-11) + 09-14..09-15 (2d) -> 1 slot
    semanal = gerar_slots(date(2026, 9, 5), date(2026, 9, 15), "WEEKLY", 4)
    assert semanal == [Slot(date(2026, 9, 5), date(2026, 9, 15), date(2026, 9, 11))]

    # BIWEEKLY começando no domingo (8d >= 7) e terminando com sobra curta (5d < 7 -> funde no fim)
    quinzenal = gerar_slots(date(2026, 9, 13), date(2026, 9, 25), "BIWEEKLY", 4)
    assert quinzenal == [Slot(date(2026, 9, 13), date(2026, 9, 25), date(2026, 9, 18))]

    # MONTHLY: set (10d < 15) + out (31d, vence 10-10) + nov (10d < 15) -> 1 slot vencendo em 10-10
    mensal = gerar_slots(date(2026, 9, 21), date(2026, 11, 10), "MONTHLY", 10)
    assert mensal == [Slot(date(2026, 9, 21), date(2026, 11, 10), date(2026, 10, 10))]


def test_t_eng_1b_04_periodo_unico_nunca_funde() -> None:
    """T-ENG-1B-04: quando existe apenas um período curto, ele é preservado sem fusão."""
    assert gerar_slots(date(2026, 9, 1), date(2026, 9, 2), "WEEKLY", 4) == [
        Slot(date(2026, 9, 1), date(2026, 9, 2), date(2026, 9, 2))
    ]
    assert gerar_slots(date(2026, 9, 1), date(2026, 9, 3), "BIWEEKLY", 4) == [
        Slot(date(2026, 9, 1), date(2026, 9, 3), date(2026, 9, 3))
    ]
    assert gerar_slots(date(2026, 9, 1), date(2026, 9, 5), "MONTHLY", 10) == [
        Slot(date(2026, 9, 1), date(2026, 9, 5), date(2026, 9, 5))
    ]


def test_t_eng_1b_05_mensal_fevereiro_28_dias() -> None:
    """T-ENG-1B-05: MONTHLY em mês de 28 dias usa limite 14 (13 dias funde, 14 dias não funde)."""
    # Fevereiro de 2027 tem 28 dias (28 // 2 = 14)
    com_13_dias = gerar_slots(date(2027, 1, 1), date(2027, 2, 13), "MONTHLY", 10)
    assert com_13_dias == [Slot(date(2027, 1, 1), date(2027, 2, 13), date(2027, 1, 10))]

    com_14_dias = gerar_slots(date(2027, 1, 1), date(2027, 2, 14), "MONTHLY", 10)
    assert com_14_dias == [
        Slot(date(2027, 1, 1), date(2027, 1, 31), date(2027, 1, 10)),
        Slot(date(2027, 2, 1), date(2027, 2, 14), date(2027, 2, 10)),
    ]


def test_t_eng_1b_06_propriedade_cobertura_com_fusao() -> None:
    """T-ENG-1B-06: propriedade aleatória (stdlib) garante cobertura exata e due_date interno."""
    gerador = random.Random(20261202)
    for frequencia in ("WEEKLY", "BIWEEKLY", "MONTHLY"):
        for _ in range(80):
            inicio = date(2026, 1, 1) + timedelta(days=gerador.randint(0, 500))
            fim = inicio + timedelta(days=gerador.randint(0, 420))
            dia_corte = (
                gerador.randint(1, 28) if frequencia == "MONTHLY" else gerador.randint(0, 6)
            )
            resultado = gerar_slots(inicio, fim, frequencia, dia_corte)
            assert len(resultado) >= 1
            assert resultado[0].period_start == inicio
            assert resultado[-1].period_end == fim
            for indice, slot in enumerate(resultado):
                assert slot.period_start <= slot.due_date <= slot.period_end
                if indice > 0:
                    assert slot.period_start == resultado[indice - 1].period_end + timedelta(days=1)


def test_t_eng_02_slots_monthly_doze_meses() -> None:
    """T-ENG-02: MONTHLY de 2026-09-01 a 2027-08-31 com dia_corte=10 gera 12 slots."""
    resultado = gerar_slots(date(2026, 9, 1), date(2027, 8, 31), "MONTHLY", 10)
    assert len(resultado) == 12
    assert resultado[0].due_date == date(2026, 9, 10)
    assert resultado[-1].due_date == date(2027, 8, 10)
    assert resultado[0].period_start == date(2026, 9, 1)
    assert resultado[-1].period_end == date(2027, 8, 31)


def test_t_eng_03_slots_biweekly_propriedades_cobertura_e_recorte() -> None:
    """T-ENG-03: BIWEEKLY cobre o intervalo sem buracos nem sobreposição e due_date é interno."""
    gerador = random.Random(20261201)
    for _ in range(60):
        deslocamento_inicio = gerador.randint(0, 400)
        duracao_dias = gerador.randint(0, 365)
        dia_corte = gerador.randint(0, 6)
        inicio = date(2026, 1, 1) + timedelta(days=deslocamento_inicio)
        fim = inicio + timedelta(days=duracao_dias)

        resultado = gerar_slots(inicio, fim, "BIWEEKLY", dia_corte)
        assert len(resultado) >= 1
        assert resultado[0].period_start == inicio
        assert resultado[-1].period_end == fim

        for indice, slot in enumerate(resultado):
            assert slot.period_start <= slot.due_date <= slot.period_end
            if indice > 0:
                anterior = resultado[indice - 1]
                assert slot.period_start == anterior.period_end + timedelta(days=1)


def test_t_eng_04_validacoes_prazos_e_aderencia() -> None:
    """T-ENG-04: entradas fora da faixa ou inválidas lançam ValueError."""
    with pytest.raises(ValueError, match="data de fim"):
        gerar_slots(date(2026, 9, 10), date(2026, 9, 1), "WEEKLY", 4)

    with pytest.raises(ValueError, match="Frequência inválida"):
        gerar_slots(date(2026, 9, 1), date(2026, 9, 30), "DAILY", 2)

    with pytest.raises(ValueError, match="entre 0 e 6"):
        gerar_slots(date(2026, 9, 1), date(2026, 9, 30), "WEEKLY", 7)

    with pytest.raises(ValueError, match="entre 0 e 6"):
        gerar_slots(date(2026, 9, 1), date(2026, 9, 30), "BIWEEKLY", -1)

    with pytest.raises(ValueError, match="entre 1 e 28"):
        gerar_slots(date(2026, 9, 1), date(2026, 9, 30), "MONTHLY", 0)

    with pytest.raises(ValueError, match="entre 1 e 28"):
        gerar_slots(date(2026, 9, 1), date(2026, 9, 30), "MONTHLY", 29)

    bool_invalido: Any = True
    dt_invalido: Any = datetime(2026, 9, 1, 10, 0)

    with pytest.raises(ValueError, match="inteiro"):
        gerar_slots(date(2026, 9, 1), date(2026, 9, 30), "WEEKLY", bool_invalido)

    with pytest.raises(ValueError, match="datetime.date"):
        gerar_slots(dt_invalido, date(2026, 9, 30), "WEEKLY", 4)

    with pytest.raises(ValueError, match="datetime.date"):
        contar_silencio([], set(), dt_invalido)


def test_t_eng_05_contar_silencio() -> None:
    """T-ENG-05: contar_silencio considera apenas due_date < hoje e para no primeiro entregue."""
    slots_semanais = gerar_slots(date(2026, 9, 1), date(2026, 9, 30), "WEEKLY", 4)

    # Nenhum slot vencido antes de 2026-09-04 (o primeiro vence em 2026-09-04)
    assert contar_silencio(slots_semanais, set(), date(2026, 9, 4)) == 0

    # Em 2026-09-18: vencidos são 09-04 e 09-11; o de 09-18 vence hoje e não entra
    assert contar_silencio(slots_semanais, set(), date(2026, 9, 18)) == 2

    # Em 2026-09-26: vencidos são 09-04, 09-11, 09-18 e 09-25; com 09-11 entregue, faltam 2.
    entregues = {date(2026, 9, 7)}
    assert contar_silencio(slots_semanais, entregues, date(2026, 9, 26)) == 2


def test_t_eng_06_planejado_ate_doze_atividades_unitarias() -> None:
    """T-ENG-06: planejado_ate com 12 atividades de 1 mês cada, no mês 4, devolve 33.3."""
    atividades = [Atividade(start_month=m, end_month=m, progresso_validado=0) for m in range(1, 13)]
    assert planejado_ate(atividades, 4) == 33.3
    assert planejado_ate([], 4) == 0.0
    assert realizado([]) == 0.0


def test_t_eng_07_planejado_e_realizado_blocos_quadrimestrais() -> None:
    """T-ENG-07: [(1,4,100), (5,8,0), (9,12,0)] no mês 6 -> planejado 50.0 e realizado 33.3."""
    atividades = [
        Atividade(1, 4, 100),
        Atividade(5, 8, 0),
        Atividade(9, 12, 0),
    ]
    assert planejado_ate(atividades, 6) == 50.0
    assert realizado(atividades) == 33.3


def test_t_eng_08_limites_estritos_do_semaforo() -> None:
    """T-ENG-08: verifica fronteiras exatas de gap, silêncio e percentual fora do plano."""
    assert semaforo(planejado=50.0, realizado=40.0, silencio=0, pct_fora=0.0) == "NO_PRAZO"
    assert semaforo(planejado=50.0, realizado=39.9, silencio=0, pct_fora=0.0) == "ATENCAO"
    assert semaforo(planejado=50.0, realizado=25.0, silencio=0, pct_fora=0.0) == "ATENCAO"
    assert semaforo(planejado=50.0, realizado=24.9, silencio=0, pct_fora=0.0) == "CRITICO"
    assert semaforo(planejado=33.3, realizado=8.3, silencio=0, pct_fora=0.0) == "ATENCAO"
    assert semaforo(planejado=50.0, realizado=50.0, silencio=1, pct_fora=0.0) == "ATENCAO"
    assert semaforo(planejado=50.0, realizado=50.0, silencio=2, pct_fora=0.0) == "CRITICO"
    assert semaforo(planejado=50.0, realizado=50.0, silencio=0, pct_fora=25.0) == "ATENCAO"
    assert semaforo(planejado=50.0, realizado=50.0, silencio=0, pct_fora=24.9) == "NO_PRAZO"


def test_t_eng_09_mes_atual_fronteiras() -> None:
    """T-ENG-09: antes do início -> 0; no mês de início -> 1; depois do fim -> total_meses."""
    inicio = date(2026, 9, 15)
    assert mes_atual(inicio, date(2026, 8, 31), 12) == 0
    assert mes_atual(inicio, date(2026, 9, 1), 12) == 0
    assert mes_atual(inicio, date(2026, 9, 15), 12) == 1
    assert mes_atual(inicio, date(2026, 9, 30), 12) == 1
    assert mes_atual(inicio, date(2028, 1, 10), 12) == 12


def test_t_eng_10_api_exemplo_diagnostico() -> None:
    """T-ENG-10: api.exemplo_diagnostico() devolve mês 4, 33.3, 10.0, -23.3 e ATENCAO."""
    assert api.exemplo_diagnostico() == {
        "mes": 4,
        "planejado": 33.3,
        "realizado": 10.0,
        "gap": -23.3,
        "semaforo": "ATENCAO",
    }
    info_versao = api.versao()
    assert info_versao["engine"] == __version__ == "0.2.0"
    assert info_versao["python"].startswith("3.")


def test_t_eng_11_api_erros_sem_excecao_solta() -> None:
    """T-ENG-11: api devolve {'erro': {'tipo': 'ValueError', ...}} para entradas inválidas."""
    casos_slots_invalidos: list[dict[str, object]] = [
        {},
        {"inicio": "2026-09-30", "fim": "2026-09-01", "frequencia": "WEEKLY", "dia_corte": 4},
        {"inicio": "data-errada", "fim": "2026-09-30", "frequencia": "WEEKLY", "dia_corte": 4},
        {"inicio": "2026-09-99", "fim": "2026-09-30", "frequencia": "WEEKLY", "dia_corte": 4},
        {"inicio": "2026-09-01", "fim": "2026-09-30", "frequencia": 123, "dia_corte": 4},
        {"inicio": "2026-09-01", "fim": "2026-09-30", "frequencia": "WEEKLY", "dia_corte": True},
    ]
    for caso in casos_slots_invalidos:
        resposta = api.slots(caso)
        assert "erro" in resposta
        assert resposta["erro"]["tipo"] == "ValueError"
        assert isinstance(resposta["erro"]["mensagem"], str)

    resposta_valida_slots = api.slots(
        {"inicio": "2026-09-01", "fim": "2026-09-06", "frequencia": "WEEKLY", "dia_corte": 0}
    )
    assert resposta_valida_slots == {
        "slots": [
            {
                "period_start": "2026-09-01",
                "period_end": "2026-09-06",
                "due_date": "2026-09-06",
            }
        ]
    }

    payload_nao_dict: Any = ["lista_invalida"]
    assert api.slots(payload_nao_dict)["erro"]["tipo"] == "ValueError"

    casos_status_invalidos: list[dict[str, object]] = [
        {},
        {
            "inicio": "2026-09-01",
            "hoje": "2026-12-01",
            "total_meses": 12,
            "atividades": [],
            "silencio": 0,
            "pct_fora": True,
        },
        {
            "inicio": "2026-09-01",
            "hoje": "2026-12-01",
            "total_meses": 0,
            "atividades": [],
            "silencio": 0,
            "pct_fora": 0,
        },
        {
            "inicio": "2026-09-01",
            "hoje": "2026-12-01",
            "total_meses": 12,
            "atividades": "invalido",
            "silencio": 0,
            "pct_fora": 0,
        },
        {
            "inicio": "2026-09-01",
            "hoje": "2026-12-01",
            "total_meses": 12,
            "atividades": [{"start_month": 5, "end_month": 2, "progresso_validado": 10}],
            "silencio": 0,
            "pct_fora": 0,
        },
        {
            "inicio": "2026-09-01",
            "hoje": "2026-12-01",
            "total_meses": 12,
            "atividades": [],
            "silencio": 0,
            "pct_fora": 0,
            "limites": {"atencao": 30, "critico": 20},
        },
    ]
    for caso in casos_status_invalidos:
        resposta = api.status_pesquisador(caso)
        assert "erro" in resposta
        assert resposta["erro"]["tipo"] == "ValueError"


def test_validacoes_adicionais_aderencia() -> None:
    """Cobre validações defensivas de Atividade, Limites, mes_atual, planejado_ate e semaforo."""
    bool_invalido: Any = True
    dt_invalido: Any = datetime(2026, 9, 1, 0, 0)

    with pytest.raises(ValueError, match="start_month"):
        Atividade(0, 2, 50)
    with pytest.raises(ValueError, match="progresso_validado"):
        Atividade(1, 2, 120)
    with pytest.raises(ValueError, match="numéricos"):
        Limites(atencao=bool_invalido, critico=25, fora_do_plano=25)
    with pytest.raises(ValueError, match="fora_do_plano"):
        Limites(atencao=10, critico=25, fora_do_plano=150)
    with pytest.raises(ValueError, match="datetime.date"):
        mes_atual(dt_invalido, date(2026, 9, 2), 12)
    with pytest.raises(ValueError, match="mes deve ser"):
        planejado_ate([], -1)
    with pytest.raises(ValueError, match="numéricos"):
        semaforo(bool_invalido, 10.0, 0, 0.0)
    with pytest.raises(ValueError, match="silencio"):
        semaforo(10.0, 10.0, -1, 0.0)
    with pytest.raises(ValueError, match="pct_fora"):
        semaforo(10.0, 10.0, 0, 101.0)


def test_t_eng_12_somente_biblioteca_padrao() -> None:
    """T-ENG-12: inspeciona os ASTs de engine/*.py garantindo uso exclusivo da stdlib."""
    modulos_permitidos = set(sys.stdlib_module_names) | {"engine"}
    arquivos_py = sorted(PASTA_ENGINE.glob("*.py"))
    assert len(arquivos_py) >= 4

    for arquivo in arquivos_py:
        arvore = ast.parse(arquivo.read_text(encoding="utf-8"), filename=str(arquivo))
        for no in ast.walk(arvore):
            if isinstance(no, ast.Import):
                for alias in no.names:
                    raiz = alias.name.split(".")[0]
                    assert raiz in modulos_permitidos, (
                        f"Import externo proibido em {arquivo}: {raiz}"
                    )
            elif isinstance(no, ast.ImportFrom) and no.level == 0 and no.module is not None:
                raiz = no.module.split(".")[0]
                assert raiz in modulos_permitidos, (
                    f"Import externo proibido em {arquivo}: {raiz}"
                )


def test_t_eng_13_script_notificar_dry_run() -> None:
    """T-ENG-13: scripts/notificar.py --dry-run imprime o semáforo esperado de cada pesquisador."""
    processo = subprocess.run(
        [sys.executable, str(SCRIPT_NOTIFICAR), "--dry-run", "--fixture", str(FIXTURE_EXEMPLO)],
        capture_output=True,
        text=True,
        check=False,
    )
    assert processo.returncode == 0, processo.stderr
    saida = processo.stdout
    assert "Ana Clara Ribeiro: semaforo=NO_PRAZO" in saida
    assert "Bruno Costa Lima: semaforo=ATENCAO" in saida
    assert "Camila Souza Martins: semaforo=CRITICO" in saida

    sem_dry_run = subprocess.run(
        [sys.executable, str(SCRIPT_NOTIFICAR)],
        capture_output=True,
        text=True,
        check=False,
    )
    assert sem_dry_run.returncode == 2


def test_t_eng_2a_b_aderencia_conta_so_as_folhas() -> None:
    """Fase 2A (Bloco B): numa hierarquia, o pai não entra na conta (dobraria o planejado)."""
    base = {
        "inicio": "2026-09-01",
        "hoje": "2027-02-15",
        "total_meses": 12,
        "silencio": 0,
        "pct_fora": 0,
    }
    plana = api.status_pesquisador(
        {
            **base,
            "atividades": [
                {"id": "f1", "start_month": 1, "end_month": 6, "progresso_validado": 50},
                {"id": "f2", "start_month": 7, "end_month": 12, "progresso_validado": 0},
            ],
        }
    )
    com_pai = api.status_pesquisador(
        {
            **base,
            "atividades": [
                {"id": "p", "start_month": 1, "end_month": 12, "progresso_validado": 25},
                {
                    "id": "f1",
                    "parent_id": "p",
                    "start_month": 1,
                    "end_month": 6,
                    "progresso_validado": 50,
                },
                {
                    "id": "f2",
                    "parent_id": "p",
                    "start_month": 7,
                    "end_month": 12,
                    "progresso_validado": 0,
                },
            ],
        }
    )
    assert com_pai == plana
