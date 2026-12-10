"""Contexto editorial oficial da SISTA IV 2027.

O enquadramento orienta a cobertura sem antecipar conclusões ou posições.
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
    "scenario_frame": (
        "O material de divulgação apresenta um cenário de negociação em que "
        "recursos, energia, tecnologia e alianças influenciam a autonomia dos "
        "participantes e em que a sobrevivência pode depender da cooperação."
    ),
    "concepts": [
        "interdependência", "soberania", "autonomia", "assimetria de poder",
        "vulnerabilidade", "liberdade", "recursos estratégicos",
        "segurança energética", "dependência tecnológica", "alianças",
        "negociação", "poder de barganha",
    ],
    "scenario_dimensions": [
        "recursos naturais e estratégicos, acesso, escassez e cadeias de suprimento",
        "energia, segurança energética, infraestrutura e dependência de fornecedores",
        "tecnologia, infraestrutura digital, conhecimento e dependência tecnológica",
        "alianças, coalizões, compromissos diplomáticos e mudanças de alinhamento",
    ],
    "analysis_questions": [
        "Quais recursos ou capacidades são essenciais para cada participante?",
        "Quem depende de quem, em que grau e com quais assimetrias?",
        "Quais alternativas existem para reduzir uma dependência ou substituir um fornecedor?",
        "Como a dependência altera o poder de negociação e o custo de recusar um acordo?",
        "Que concessões, garantias ou contrapartidas aparecem nas negociações?",
        "Como alianças e coalizões alteram as opções disponíveis aos participantes?",
        "Quem recebe os benefícios e quem assume os custos ou riscos de cada decisão?",
        "Quais acordos foram efetivamente firmados e quais pontos permaneceram sem solução?",
    ],
    "editorial_axes": [
        "dependência econômica, comercial e cadeias de suprimento",
        "recursos naturais, matérias-primas e recursos estratégicos",
        "dependência energética e segurança do abastecimento",
        "dependência tecnológica, digital e de infraestrutura",
        "alianças, coalizões e compromissos diplomáticos",
        "negociação, poder de barganha, concessões e alternativas",
        "soberania, autonomia, vulnerabilidade e liberdade",
        "relações de poder e distribuição de custos e benefícios",
    ],
    "quote": (
        "A liberdade, no seu sentido mais profundo, não é a ausência de dependência, "
        "mas a capacidade de escolher de quem e como dependemos."
    ),
}


def edition_prompt_context() -> str:
    """Retorna instruções editoriais para contextualizar tarefas de IA."""
    concepts = ", ".join(EDITION_CONTEXT["concepts"])
    dimensions = "; ".join(EDITION_CONTEXT["scenario_dimensions"])
    axes = "; ".join(EDITION_CONTEXT["editorial_axes"])
    questions = "\n".join(f"- {item}" for item in EDITION_CONTEXT["analysis_questions"])
    return (
        "CONTEXTO EDITORIAL DA EDIÇÃO — SISTA IV 2027\n"
        "Evento: SISTA IV — Simulação Intercolegial do São Tomás de Aquino.\n"
        "Datas: 21, 22 e 23 de maio de 2027. Local: Centro Educacional São Tomás de Aquino.\n"
        "Tema oficial: DEPENDÊNCIA. Referência conceitual informada pela organização: Amartya Sen.\n"
        f"Questão orientadora: {EDITION_CONTEXT['guiding_question']}\n"
        f"Enquadramento divulgado: {EDITION_CONTEXT['scenario_frame']}\n"
        f"Conceitos úteis: {concepts}.\n"
        f"Dimensões do cenário: {dimensions}.\n"
        f"Eixos editoriais possíveis: {axes}.\n"
        "Perguntas de apuração que podem orientar a análise, quando pertinentes:\n"
        f"{questions}\n"
        "Use esse contexto apenas para reconhecer relevância e organizar a cobertura. "
        "Não presuma que todos os participantes tenham os mesmos recursos, interesses, "
        "alianças ou vulnerabilidades. Não atribua posições, intenções ou acordos sem "
        "registro verificável. Não force uma relação com o tema quando ela não estiver "
        "sustentada pelo material. Não trate o enquadramento temático como prova, não "
        "confunda a simulação com acontecimentos reais e não acrescente fatos externos. "
        "Preserve falas literais, atribuições, incertezas e a distinção entre fato, opinião, "
        "análise e hipótese. A cobertura deve permanecer plural, independente e baseada em evidências."
    )


def add_edition_context(messages: list[dict[str, object]]) -> list[dict[str, object]]:
    """Acrescenta o contexto oficial ao prompt de sistema sem alterar os dados do usuário."""
    copied = [dict(message) for message in messages]
    context = edition_prompt_context()
    for message in copied:
        if message.get("role") == "system":
            original = str(message.get("content") or "")
            message["content"] = context + "\n\n" + original
            break
    else:
        copied.insert(0, {"role": "system", "content": context})
    return copied
