"""Contexto editorial oficial da SISTA IV 2027.

Este contexto orienta a organização editorial, mas não deve induzir conclusões.
"""
from __future__ import annotations

EDITION_CONTEXT = {
    "event": "SISTA IV — Simulação Intercolegial do São Tomás de Aquino",
    "year": 2027,
    "dates": ["2027-05-21", "2027-05-22", "2027-05-23"],
    "date_label": "21, 22 e 23 de maio de 2027",
    "location": "Centro Educacional São Tomás de Aquino",
    "theme": "DEPENDÊNCIA",
    "reference": "Amartya Sen",
    "guiding_question": (
        "Como as relações de dependência moldam, garantem ou privam a liberdade "
        "no cenário global?"
    ),
    "concepts": [
        "interdependência", "soberania", "autonomia", "assimetria de poder",
        "vulnerabilidade", "liberdade",
    ],
    "editorial_axes": [
        "dependência econômica e comercial",
        "dependência tecnológica e digital",
        "dependência energética e de recursos naturais",
        "dependência política e diplomática",
        "soberania, autonomia e liberdade",
        "relações de poder entre países",
    ],
    "quote": (
        "A liberdade, no seu sentido mais profundo, não é a ausência de dependência, "
        "mas a capacidade de escolher de quem e como dependemos."
    ),
}

def edition_prompt_context() -> str:
    """Retorna instruções editoriais para contextualizar tarefas de IA."""
    concepts = ", ".join(EDITION_CONTEXT["concepts"])
    axes = "; ".join(EDITION_CONTEXT["editorial_axes"])
    return (
        "CONTEXTO EDITORIAL DA EDIÇÃO — SISTA IV 2027\n"
        "Evento: SISTA IV — Simulação Intercolegial do São Tomás de Aquino.\n"
        "Datas: 21, 22 e 23 de maio de 2027. Local: Centro Educacional São Tomás de Aquino.\n"
        "Tema oficial: DEPENDÊNCIA. Referência conceitual informada pela organização: Amartya Sen.\n"
        f"Questão orientadora: {EDITION_CONTEXT['guiding_question']}\n"
        f"Conceitos úteis: {concepts}. Eixos possíveis: {axes}.\n"
        "Use esse contexto apenas para reconhecer relevância e organizar a cobertura. "
        "Não force uma relação com o tema quando ela não estiver sustentada pelo material. "
        "Não trate o enquadramento temático como prova, não presuma posições de delegações "
        "e não acrescente fatos externos. Preserve falas literais, atribuições, incertezas "
        "e a distinção entre fato, opinião, análise e hipótese. A cobertura deve permanecer "
        "plural, independente e baseada em evidências."
    )

def add_edition_context(messages: list[dict[str, object]]) -> list[dict[str, object]]:
    """Acrescenta o contexto oficial ao prompt de sistema sem alterar os dados do usuário."""
    copied = [dict(message) for message in messages]
    context = edition_prompt_context()
    for message in copied:
        if message.get("role") == "system":
            original = str(message.get("content") or "")
            message["content"] = context + "\\n\\n" + original
            break
    else:
        copied.insert(0, {"role": "system", "content": context})
    return copied
