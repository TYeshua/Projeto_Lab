"""Script de avaliação de semáforos de pesquisadores (Fase 0: somente --dry-run com fixture)."""

from __future__ import annotations

import argparse
import importlib
import json
import sys
from pathlib import Path
from typing import Any

RAIZ_REPO = Path(__file__).resolve().parents[1]
CAMINHO_ENGINE = RAIZ_REPO / "engine"
if str(CAMINHO_ENGINE) not in sys.path:
    sys.path.insert(0, str(CAMINHO_ENGINE))

FIXTURE_PADRAO = Path(__file__).resolve().parent / "fixtures" / "pesquisadores_exemplo.json"


def _carregar_api() -> Any:
    """Importa engine.api após garantir que o diretório do pacote está no sys.path."""
    return importlib.import_module("engine.api")


def _carregar_fixture(caminho: Path) -> dict[str, Any]:
    """Lê e valida a estrutura básica do arquivo JSON de fixture."""
    conteudo = json.loads(caminho.read_text(encoding="utf-8"))
    if not isinstance(conteudo, dict):
        raise TypeError("A fixture deve conter um objeto JSON na raiz.")
    if "hoje" not in conteudo or "pesquisadores" not in conteudo:
        raise ValueError("A fixture deve conter os campos 'hoje' e 'pesquisadores'.")
    if not isinstance(conteudo["pesquisadores"], list):
        raise TypeError("O campo 'pesquisadores' deve ser uma lista.")
    return conteudo


def executar_dry_run(caminho_fixture: Path) -> list[str]:
    """Processa a fixture via engine.api e devolve as linhas formatadas de saída."""
    api = _carregar_api()
    dados = _carregar_fixture(caminho_fixture)
    hoje = dados["hoje"]
    linhas: list[str] = []

    for item in dados["pesquisadores"]:
        if not isinstance(item, dict) or "nome" not in item:
            raise ValueError("Cada pesquisador da fixture deve ser um objeto com o campo 'nome'.")
        nome = str(item["nome"])
        payload: dict[str, Any] = {
            "inicio": item["inicio"],
            "hoje": item.get("hoje", hoje),
            "total_meses": item["total_meses"],
            "atividades": item["atividades"],
            "silencio": item["silencio"],
            "pct_fora": item["pct_fora"],
        }
        if "limites" in item:
            payload["limites"] = item["limites"]

        resultado = api.status_pesquisador(payload)
        if "erro" in resultado:
            mensagem = resultado["erro"]["mensagem"]
            raise ValueError(f"Erro ao calcular status de {nome}: {mensagem}")

        linhas.append(
            f"[DRY-RUN] {nome}: semaforo={resultado['semaforo']} "
            f"(mes={resultado['mes']}, planejado={resultado['planejado']}%, "
            f"realizado={resultado['realizado']}%, gap={resultado['gap']}%)"
        )

    return linhas


def main(argv: list[str] | None = None) -> int:
    """ Ponto de entrada da CLI de notificações na Fase 0."""
    parser = argparse.ArgumentParser(
        description="Avalia o semáforo dos pesquisadores usando engine.api (Fase 0: --dry-run)."
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Executa apenas em modo simulação local sem envio de e-mails.",
    )
    parser.add_argument(
        "--fixture",
        type=Path,
        default=FIXTURE_PADRAO,
        help="Caminho para o arquivo JSON de fixture.",
    )

    args = parser.parse_args(argv)
    if not args.dry_run:
        print(
            "Erro: na Fase 0 apenas o modo --dry-run com --fixture está habilitado.",
            file=sys.stderr,
        )
        return 2

    if not args.fixture.is_file():
        print(f"Erro: arquivo de fixture não encontrado: {args.fixture}", file=sys.stderr)
        return 1

    try:
        linhas = executar_dry_run(args.fixture)
    except (OSError, json.JSONDecodeError, TypeError, ValueError, KeyError) as exc:
        print(f"Erro ao processar fixture: {exc}", file=sys.stderr)
        return 1

    for linha in linhas:
        print(linha)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
