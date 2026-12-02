"""Validação do Plano de Trabalho: erros que impedem o envio, avisos e completude.

As regras de ERRO são espelhadas em SQL na função ``public.validate_plan_snapshot``
(migração da Fase 1A). Qualquer mudança aqui exige a mesma mudança lá; o teste de
paridade (fixtures em ``engine/tests/fixtures/planos``) garante que as duas concordam.
"""

from __future__ import annotations

from datetime import date
from typing import Any

LIMITE_MESES = 48
TAMANHO_MINIMO_TITULO = 10
TOTAL_ITENS_COMPLETUDE = 11
TAMANHO_RESUMO_AVISO = 60


def _texto(valor: object) -> str:
    """Normaliza um campo de texto como o SQL faz com btrim(coalesce(x, ''))."""
    if valor is None:
        return ""
    if not isinstance(valor, str):
        raise ValueError("Campos de texto do plano devem ser strings.")
    return valor.strip(" ")


def _data(valor: object, campo: str) -> date | None:
    """Converte uma data ISO opcional (None ou string vazia viram None)."""
    if valor is None or valor == "":
        return None
    if not isinstance(valor, str):
        raise ValueError(f"O campo {campo!r} deve ser uma data ISO YYYY-MM-DD.")
    try:
        return date.fromisoformat(valor)
    except ValueError as exc:
        raise ValueError(f"Data inválida em {campo!r}: {valor!r}.") from exc


def _lista(plano: dict[str, Any], chave: str) -> list[dict[str, Any]]:
    """Lê uma lista de objetos opcional do plano."""
    bruto = plano.get(chave)
    if bruto is None:
        return []
    if not isinstance(bruto, list) or not all(isinstance(item, dict) for item in bruto):
        raise ValueError(f"O campo {chave!r} deve ser uma lista de objetos.")
    return bruto


def _inteiro(valor: object, campo: str) -> int:
    """Lê um inteiro puro (rejeita booleanos)."""
    if not isinstance(valor, int) or isinstance(valor, bool):
        raise ValueError(f"O campo {campo!r} deve ser um número inteiro.")
    return valor


def total_meses(inicio: date | None, fim: date | None) -> int | None:
    """Meses de calendário da vigência, contando o mês inicial e o final (None se inválido)."""
    if inicio is None or fim is None or fim < inicio:
        return None
    return (fim.year - inicio.year) * 12 + fim.month - inicio.month + 1


def _item(aba: int, campo: str, mensagem: str) -> dict[str, Any]:
    return {"aba": aba, "campo": campo, "mensagem": mensagem}


def _resumir(texto: str) -> str:
    if len(texto) <= TAMANHO_RESUMO_AVISO:
        return texto
    return texto[:TAMANHO_RESUMO_AVISO].rstrip() + "…"


def _chave_posicao(item: dict[str, Any]) -> tuple[bool, int, str]:
    """Ordem por position (nulos por último) e depois título, igual ao SQL."""
    posicao = item.get("position")
    titulo = item.get("title")
    return (
        posicao is None,
        posicao if isinstance(posicao, int) and not isinstance(posicao, bool) else 0,
        titulo if isinstance(titulo, str) else "",
    )


def validar_plano(plano: dict[str, Any]) -> dict[str, Any]:
    """Valida um plano no formato do snapshot e devolve erros, avisos e completude."""
    if not isinstance(plano, dict):
        raise ValueError("O plano deve ser um objeto JSON (dict).")

    inicio = _data(plano.get("start_date"), "start_date")
    fim = _data(plano.get("end_date"), "end_date")
    meses = total_meses(inicio, fim)

    titulo = _texto(plano.get("title"))
    resumo = _texto(plano.get("summary"))
    introducao = _texto(plano.get("introduction"))
    justificativa = _texto(plano.get("justification"))
    objetivo_geral = _texto(plano.get("general_objective"))

    objetivos = _lista(plano, "objectives")
    etapas = _lista(plano, "steps")
    atividades = sorted(_lista(plano, "activities"), key=_chave_posicao)
    referencias = _lista(plano, "references")

    especificos = [o for o in objetivos if o.get("type") == "SPECIFIC_OBJECTIVE"]
    resultados = [o for o in objetivos if o.get("type") == "EXPECTED_RESULT"]

    erros: list[dict[str, Any]] = []
    avisos: list[dict[str, Any]] = []

    # Aba 1 — Dados institucionais
    if inicio is None:
        erros.append(_item(1, "start_date", "Informe a data de início."))
    if fim is None:
        erros.append(_item(1, "end_date", "Informe a data de término."))
    if inicio is not None and fim is not None and fim <= inicio:
        erros.append(_item(1, "end_date", "A data de término deve ser posterior à data de início."))
    if meses is not None and meses > LIMITE_MESES:
        erros.append(_item(1, "end_date", "A vigência não pode passar de 48 meses."))

    # Aba 2 — Fundamentação
    if len(titulo) < TAMANHO_MINIMO_TITULO:
        erros.append(_item(2, "title", "O título deve ter pelo menos 10 caracteres."))
    if resumo == "":
        erros.append(_item(2, "summary", "Escreva o resumo."))
    if introducao == "":
        avisos.append(_item(2, "introduction", "A introdução está vazia."))
    if justificativa == "":
        avisos.append(_item(2, "justification", "A justificativa está vazia."))

    # Aba 3 — Escopo e metas
    if objetivo_geral == "":
        erros.append(_item(3, "general_objective", "Escreva o objetivo geral."))
    if not especificos:
        erros.append(_item(3, "objectives", "Cadastre ao menos um objetivo específico."))
    if not resultados:
        erros.append(_item(3, "expected_results", "Cadastre ao menos um resultado esperado."))

    # Aba 4 — Metodologia
    if not etapas:
        erros.append(_item(4, "steps", "Cadastre ao menos uma etapa da metodologia."))
    objetivos_com_etapa = {e.get("objective_id") for e in etapas}
    for objetivo in sorted(especificos, key=_chave_posicao):
        if objetivo.get("id") not in objetivos_com_etapa:
            descricao = _resumir(_texto(objetivo.get("description")))
            mensagem = f'O objetivo específico "{descricao}" não tem nenhuma etapa ligada.'
            avisos.append(_item(4, "steps", mensagem))

    # Aba 5 — Cronograma
    atividades_fora = False
    if not atividades:
        erros.append(_item(5, "activities", "Cadastre ao menos uma atividade no cronograma."))
    elif meses is not None:
        for atividade in atividades:
            fim_atividade = _inteiro(atividade.get("end_month"), "end_month")
            if fim_atividade > meses:
                atividades_fora = True
                erros.append(
                    _item(
                        5,
                        "activities",
                        f'A atividade "{atividade.get("title")}" termina depois do fim da vigência '
                        f"(mês {fim_atividade} de {meses}).",
                    )
                )

    etapas_com_atividade = {a.get("step_id") for a in atividades}
    for etapa in sorted(etapas, key=_chave_posicao):
        if etapa.get("id") not in etapas_com_atividade:
            avisos.append(
                _item(5, "activities", f'A etapa "{etapa.get("title")}" não tem nenhuma atividade.')
            )

    if meses is not None and atividades:
        cobertos: set[int] = set()
        for atividade in atividades:
            comeco = max(1, _inteiro(atividade.get("start_month"), "start_month"))
            termino = min(meses, _inteiro(atividade.get("end_month"), "end_month"))
            cobertos.update(range(comeco, termino + 1))
        vazios = [mes for mes in range(1, meses + 1) if mes not in cobertos]
        if vazios:
            avisos.append(
                _item(5, "activities", "Meses sem atividade: " + ", ".join(str(m) for m in vazios))
            )

    # Aba 6 — Referências
    if not referencias:
        avisos.append(_item(6, "references", "Nenhuma referência cadastrada."))

    itens_ok = [
        inicio is not None
        and fim is not None
        and fim > inicio
        and meses is not None
        and meses <= LIMITE_MESES,
        len(titulo) >= TAMANHO_MINIMO_TITULO,
        resumo != "",
        introducao != "",
        justificativa != "",
        objetivo_geral != "",
        bool(especificos),
        bool(resultados),
        bool(etapas),
        bool(atividades) and not atividades_fora,
        bool(referencias),
    ]
    completude = round(100.0 * sum(itens_ok) / TOTAL_ITENS_COMPLETUDE, 1)

    return {
        "erros": erros,
        "avisos": avisos,
        "total_meses": meses,
        "completude": completude,
    }
