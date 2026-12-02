#!/usr/bin/env python3
"""Robô de manutenção do Storage, limpeza de órfãs/erros e alerta de uso (Fase 1C — Bloco C2).

Usa exclusivamente a biblioteca padrão do Python (`urllib.request`, `subprocess`, `json`, `pathlib`)
e `psql` via `subprocess`. Nenhuma dependência externa é necessária.

Comandos:
  backup-incremental --desde AAAA-MM-DD [--saida PASTA]
  backup-completo    --saida PASTA
  limpar-orfas       [--apagar] [--dias 7] [--limite 200]
  uso
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

BUCKET_EVIDENCIAS = "evidencias"
LIMITE_BANCO_BYTES = 500 * 1024 * 1024  # 500 MB (plano gratuito)
LIMITE_BUCKET_BYTES = 1024 * 1024 * 1024  # 1 GB (plano gratuito)
LIMIAR_ALERTA_PCT = 70.0


@dataclass(frozen=True)
class ObjetoStorage:
    """Metadados mínimos de um objeto no bucket de evidências."""

    name: str
    size: int
    created_at: datetime


def _parse_iso_dt(valor: str) -> datetime:
    texto = valor.strip()
    if texto.endswith("Z"):
        texto = f"{texto[:-1]}+00:00"
    dt = datetime.fromisoformat(texto)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def selecionar_orfas(
    objetos: list[ObjetoStorage],
    paths_citados: set[str],
    agora: datetime,
    *,
    dias_minimos: int = 7,
    limite: int = 200,
) -> list[ObjetoStorage]:
    """Seleciona objetos não citados em `report_evidences`, mais antigos que `dias_minimos`.

    Respeita estritamente o limite máximo por execução (padrão 200) e nunca inclui objetos citados.
    """
    agora_utc = agora.replace(tzinfo=UTC) if agora.tzinfo is None else agora.astimezone(UTC)
    corte = agora_utc - timedelta(days=dias_minimos)
    candidatos = [
        obj
        for obj in objetos
        if obj.name not in paths_citados and obj.created_at < corte
    ]
    candidatos.sort(key=lambda o: (o.created_at, o.name))
    return candidatos[: max(0, limite)]


def montar_manifesto(
    objetos: list[ObjetoStorage],
    *,
    desde: str | None = None,
    gerado_em: datetime | None = None,
) -> dict[str, Any]:
    """Monta o JSON `manifesto.json` com nome, tamanho e data de cada imagem baixada."""
    ts = (gerado_em or datetime.now(UTC)).astimezone(UTC)
    ordenados = sorted(objetos, key=lambda o: o.name)
    return {
        "gerado_em": ts.isoformat(),
        "desde": desde,
        "total": len(ordenados),
        "total_bytes": sum(o.size for o in ordenados),
        "objetos": [
            {
                "name": o.name,
                "size": o.size,
                "created_at": o.created_at.astimezone(UTC).isoformat(),
            }
            for o in ordenados
        ],
    }


def calcular_uso(
    banco_bytes: int,
    bucket_bytes: int,
    *,
    limite_banco: int = LIMITE_BANCO_BYTES,
    limite_bucket: int = LIMITE_BUCKET_BYTES,
    limiar_pct: float = LIMIAR_ALERTA_PCT,
) -> dict[str, Any]:
    """Calcula percentuais de uso do banco e bucket e o código de saída (1 se passar de 70%)."""
    banco_pct = round((banco_bytes * 100.0) / limite_banco, 2) if limite_banco > 0 else 0.0
    bucket_pct = round((bucket_bytes * 100.0) / limite_bucket, 2) if limite_bucket > 0 else 0.0
    alerta = banco_pct > limiar_pct or bucket_pct > limiar_pct
    return {
        "banco_bytes": banco_bytes,
        "banco_mb": round(banco_bytes / (1024 * 1024), 2),
        "banco_pct": banco_pct,
        "bucket_bytes": bucket_bytes,
        "bucket_mb": round(bucket_bytes / (1024 * 1024), 2),
        "bucket_pct": bucket_pct,
        "alerta": alerta,
        "exit_code": 1 if alerta else 0,
    }


def _env_obrigatoria(nome: str) -> str:
    valor = os.environ.get(nome, "").strip()
    if not valor:
        raise RuntimeError(f"Variável de ambiente obrigatória ausente: {nome}")
    return valor


def _run_psql_scalar(db_url: str, sql: str) -> str:
    proc = subprocess.run(
        ["psql", db_url, "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", sql],
        check=True,
        capture_output=True,
        text=True,
    )
    return proc.stdout.strip()


def _storage_request(
    supabase_url: str,
    service_key: str,
    method: str,
    path: str,
    body: dict[str, Any] | None = None,
) -> bytes:
    base = supabase_url.rstrip("/")
    url = f"{base}{path}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
    }
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=60) as resp:  # noqa: S310
        raw: bytes = resp.read()
        return raw


def listar_objetos_bucket(
    supabase_url: str,
    service_key: str,
    bucket: str = BUCKET_EVIDENCIAS,
    prefixo: str = "",
) -> list[ObjetoStorage]:
    """Lista recursivamente todos os arquivos de um bucket via API REST do Supabase Storage."""
    encontrados: list[ObjetoStorage] = []
    offset = 0
    page_size = 100

    while True:
        payload = {
            "prefix": prefixo,
            "limit": page_size,
            "offset": offset,
            "sortBy": {"column": "name", "order": "asc"},
        }
        raw = _storage_request(
            supabase_url,
            service_key,
            "POST",
            f"/storage/v1/object/list/{urllib.parse.quote(bucket, safe='')}",
            body=payload,
        )
        itens = json.loads(raw.decode("utf-8"))
        if not isinstance(itens, list) or not itens:
            break

        for item in itens:
            if not isinstance(item, dict):
                continue
            nome_curto = str(item.get("name") or "").strip("/")
            if not nome_curto:
                continue
            caminho = f"{prefixo}/{nome_curto}" if prefixo else nome_curto
            if item.get("id") is None:
                # Subpasta virtual
                encontrados.extend(
                    listar_objetos_bucket(supabase_url, service_key, bucket, caminho)
                )
            else:
                meta = item.get("metadata") or {}
                tamanho_raw = meta.get("size", 0) if isinstance(meta, dict) else 0
                tamanho = int(tamanho_raw) if str(tamanho_raw).isdigit() else 0
                criado_raw = str(item.get("created_at") or datetime.now(UTC).isoformat())
                encontrados.append(
                    ObjetoStorage(name=caminho, size=tamanho, created_at=_parse_iso_dt(criado_raw))
                )

        if len(itens) < page_size:
            break
        offset += page_size

    return encontrados


def baixar_objetos(
    supabase_url: str,
    service_key: str,
    objetos: list[ObjetoStorage],
    pasta_saida: Path,
    *,
    desde: str | None = None,
) -> Path:
    """Baixa os objetos para `pasta_saida` e escreve `manifesto.json`."""
    pasta_saida.mkdir(parents=True, exist_ok=True)
    for obj in objetos:
        quoted = urllib.parse.quote(obj.name, safe="/")
        conteudo = _storage_request(
            supabase_url,
            service_key,
            "GET",
            f"/storage/v1/object/{BUCKET_EVIDENCIAS}/{quoted}",
        )
        destino = pasta_saida / obj.name
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_bytes(conteudo)

    manifesto = montar_manifesto(objetos, desde=desde)
    manifesto_path = pasta_saida / "manifesto.json"
    manifesto_path.write_text(json.dumps(manifesto, ensure_ascii=False, indent=2), encoding="utf-8")
    return manifesto_path


def _cmd_backup_incremental(args: argparse.Namespace) -> int:
    supabase_url = _env_obrigatoria("SUPABASE_URL")
    service_key = _env_obrigatoria("SUPABASE_SERVICE_ROLE_KEY")
    data_desde = date.fromisoformat(args.desde)
    corte = datetime(data_desde.year, data_desde.month, data_desde.day, tzinfo=UTC)

    todos = listar_objetos_bucket(supabase_url, service_key)
    filtrados = [o for o in todos if o.created_at >= corte]
    pasta = Path(args.saida)
    baixar_objetos(supabase_url, service_key, filtrados, pasta, desde=args.desde)
    print(
        f"[backup-incremental] {len(filtrados)} objeto(s) baixado(s) desde {args.desde} em {pasta}"
    )
    return 0


def _cmd_backup_completo(args: argparse.Namespace) -> int:
    supabase_url = _env_obrigatoria("SUPABASE_URL")
    service_key = _env_obrigatoria("SUPABASE_SERVICE_ROLE_KEY")

    todos = listar_objetos_bucket(supabase_url, service_key)
    pasta = Path(args.saida)
    baixar_objetos(supabase_url, service_key, todos, pasta, desde=None)
    print(f"[backup-completo] {len(todos)} objeto(s) baixado(s) em {pasta}")
    return 0


def _cmd_limpar_orfas(args: argparse.Namespace) -> int:
    db_url = _env_obrigatoria("SUPABASE_DB_URL")
    supabase_url = _env_obrigatoria("SUPABASE_URL")
    service_key = _env_obrigatoria("SUPABASE_SERVICE_ROLE_KEY")

    bruto = _run_psql_scalar(
        db_url,
        "select storage_path from public.report_evidences where storage_path is not null;",
    )
    citados = {linha.strip() for linha in bruto.splitlines() if linha.strip()}
    todos = listar_objetos_bucket(supabase_url, service_key)
    orfas = selecionar_orfas(
        todos,
        citados,
        datetime.now(UTC),
        dias_minimos=args.dias,
        limite=args.limite,
    )

    print(f"[limpar-orfas] {len(orfas)} imagem(ns) órfã(s) encontrada(s) (> {args.dias} dias).")
    for obj in orfas:
        print(f"  - {obj.name} ({obj.size} bytes, criada em {obj.created_at.isoformat()})")

    if args.apagar:
        if orfas:
            prefixes = [o.name for o in orfas]
            _storage_request(
                supabase_url,
                service_key,
                "DELETE",
                f"/storage/v1/object/{BUCKET_EVIDENCIAS}",
                body={"prefixes": prefixes},
            )
            print(f"[limpar-orfas] {len(prefixes)} imagem(ns) órfã(s) apagada(s) via Storage API.")

        removidos = _run_psql_scalar(
            db_url,
            (
                "with d as ("
                "delete from public.client_errors "
                "where created_at < now() - interval '90 days' returning 1"
                ") select count(*) from d;"
            ),
        )
        print(
            f"[limpar-orfas] {removidos or '0'} registro(s) antigo(s) de "
            "client_errors (> 90 dias) apagado(s)."
        )
    else:
        print("[limpar-orfas] Modo simulação (passe --apagar para remover).")

    return 0


def _cmd_uso(_args: argparse.Namespace) -> int:
    db_url = _env_obrigatoria("SUPABASE_DB_URL")
    db_bytes_str = _run_psql_scalar(db_url, "select pg_database_size(current_database());")
    bucket_bytes_str = _run_psql_scalar(
        db_url,
        (
            "select coalesce(sum("
            "case when (metadata->>'size') ~ '^\\d+$' then (metadata->>'size')::bigint else 0 end"
            "), 0) from storage.objects where bucket_id = 'evidencias';"
        ),
    )
    resumo = calcular_uso(int(db_bytes_str or "0"), int(bucket_bytes_str or "0"))
    print(
        f"[uso] Banco: {resumo['banco_mb']} MB ({resumo['banco_pct']}% de 500 MB) | "
        f"Bucket evidencias: {resumo['bucket_mb']} MB ({resumo['bucket_pct']}% de 1024 MB)"
    )
    if resumo["alerta"]:
        print("[uso] ALERTA: uso ultrapassou 70% do limite do plano gratuito!", file=sys.stderr)
    return int(resumo["exit_code"])


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Robô de manutenção do Storage e uso (lab-manager)."
    )
    sub = parser.add_subparsers(dest="comando", required=True)

    p_inc = sub.add_parser("backup-incremental", help="Baixa imagens criadas desde AAAA-MM-DD.")
    p_inc.add_argument("--desde", required=True, help="Data inicial ISO (AAAA-MM-DD).")
    p_inc.add_argument("--saida", default="imagens", help="Pasta de destino (padrão: imagens).")
    p_inc.set_defaults(func=_cmd_backup_incremental)

    p_full = sub.add_parser("backup-completo", help="Baixa todas as imagens do bucket.")
    p_full.add_argument("--saida", required=True, help="Pasta de destino local.")
    p_full.set_defaults(func=_cmd_backup_completo)

    p_clean = sub.add_parser("limpar-orfas", help="Lista ou remove imagens órfãs e erros antigos.")
    p_clean.add_argument("--apagar", action="store_true", help="Efetiva a remoção pela API.")
    p_clean.add_argument("--dias", type=int, default=7, help="Idade mínima em dias (padrão: 7).")
    p_clean.add_argument(
        "--limite", type=int, default=200, help="Máximo por execução (padrão: 200)."
    )
    p_clean.set_defaults(func=_cmd_limpar_orfas)

    p_uso = sub.add_parser("uso", help="Verifica uso do banco e bucket e falha acima de 70%.")
    p_uso.set_defaults(func=_cmd_uso)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    fn = args.func
    return int(fn(args))


if __name__ == "__main__":
    raise SystemExit(main())
