from __future__ import annotations

import json
import math
import os
import random
import re
import time
from collections import deque
from threading import RLock
from typing import Any


class GroqRequestTooLarge(RuntimeError):
    """A chamada estimada excede o orçamento seguro configurado para a janela TPM."""


_LOCK = RLock()
_RESERVATIONS: deque[tuple[float, int]] = deque()
_LAST_CALL_AT = 0.0


def _settings() -> tuple[int, float, float, int]:
    limit = max(1000, int(os.getenv("SISTA_GROQ_TPM_LIMIT", "8000")))
    factor = min(0.95, max(0.40, float(os.getenv("SISTA_GROQ_TPM_SAFETY_FACTOR", "0.72"))))
    interval = max(0.0, float(os.getenv("SISTA_GROQ_MIN_INTERVAL_SECONDS", "1.0")))
    attempts = max(1, min(8, int(os.getenv("SISTA_GROQ_MAX_ATTEMPTS", "5"))))
    return limit, factor, interval, attempts


def estimate_request_tokens(kwargs: dict[str, Any]) -> int:
    """Estimativa conservadora para controlar a fila; não substitui a contagem oficial da Groq."""
    messages = kwargs.get("messages") or []
    serialized = json.dumps(messages, ensure_ascii=False, default=str)
    input_chars = len(serialized) + len(str(kwargs.get("model") or "")) + 160
    estimated_input = math.ceil((input_chars / 3.1) * 1.18)
    output_budget = int(kwargs.get("max_tokens") or kwargs.get("max_completion_tokens") or 1024)
    return max(1, estimated_input + output_budget)


def _retry_after_seconds(exc: Exception, attempt: int) -> float:
    message = str(exc)
    patterns = [
        r"try again in\s+([0-9]+(?:\.[0-9]+)?)\s*s",
        r"retry[- ]after[:= ]+([0-9]+(?:\.[0-9]+)?)",
    ]
    for pattern in patterns:
        match = re.search(pattern, message, re.IGNORECASE)
        if match:
            return max(0.1, float(match.group(1)))

    # Alguns erros retornam durações como 1m2.5s.
    match = re.search(r"try again in\s+(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?", message, re.IGNORECASE)
    if match and (match.group(1) or match.group(2)):
        return max(0.1, int(match.group(1) or 0) * 60 + float(match.group(2) or 0))

    response = getattr(exc, "response", None)
    headers = getattr(response, "headers", {}) or {}
    retry_after = headers.get("retry-after") or headers.get("Retry-After")
    if retry_after:
        try:
            return max(0.1, float(retry_after))
        except (TypeError, ValueError):
            pass
    reset = headers.get("x-ratelimit-reset-tokens") or headers.get("X-RateLimit-Reset-Tokens")
    if reset:
        match = re.search(r"([0-9]+(?:\.[0-9]+)?)", str(reset))
        if match:
            return max(0.1, float(match.group(1)))
    return min(2 ** (attempt + 1), 60.0) + random.uniform(0.1, 0.8)


def _reserve_budget(estimated_tokens: int, budget: int, interval: float) -> None:
    global _LAST_CALL_AT
    now = time.monotonic()
    while _RESERVATIONS and _RESERVATIONS[0][0] <= now - 60.0:
        _RESERVATIONS.popleft()

    if estimated_tokens > budget:
        raise GroqRequestTooLarge(
            f"A chamada foi estimada em {estimated_tokens} tokens, acima do orçamento seguro de "
            f"{budget} tokens por janela. Reduza o tamanho do bloco ou o limite de saída."
        )

    while True:
        now = time.monotonic()
        while _RESERVATIONS and _RESERVATIONS[0][0] <= now - 60.0:
            _RESERVATIONS.popleft()
        reserved = sum(tokens for _, tokens in _RESERVATIONS)
        wait_for_window = 0.0
        if reserved + estimated_tokens > budget and _RESERVATIONS:
            wait_for_window = max(0.1, _RESERVATIONS[0][0] + 60.05 - now)
        wait_for_spacing = max(0.0, _LAST_CALL_AT + interval - now)
        wait_seconds = max(wait_for_window, wait_for_spacing)
        if wait_seconds <= 0:
            _RESERVATIONS.append((now, estimated_tokens))
            _LAST_CALL_AT = now
            return
        time.sleep(wait_seconds)


def groq_chat_completion(client: Any, **kwargs: Any) -> Any:
    """Fila global: serializa chamadas, reserva TPM e retenta 429 sem perder a tarefa."""
    global _LAST_CALL_AT
    limit, factor, interval, attempts = _settings()
    safe_budget = max(800, int(limit * factor))
    estimated_tokens = estimate_request_tokens(kwargs)

    # O lock cobre reserva e chamada para que módulos diferentes não disparem
    # requisições simultâneas usando filas independentes.
    with _LOCK:
        _reserve_budget(estimated_tokens, safe_budget, interval)
        reservation_at = _RESERVATIONS[-1][0]
        for attempt in range(attempts):
            try:
                response = client.chat.completions.create(**kwargs)
                usage = getattr(response, "usage", None)
                actual = None
                if usage is not None:
                    prompt = getattr(usage, "prompt_tokens", None)
                    completion = getattr(usage, "completion_tokens", None)
                    if isinstance(prompt, int) and isinstance(completion, int):
                        actual = max(1, prompt + completion)
                if actual is not None and _RESERVATIONS:
                    created_at, _ = _RESERVATIONS[-1]
                    _RESERVATIONS[-1] = (created_at, min(estimated_tokens, actual))
                return response
            except Exception as exc:
                message = str(exc).lower()
                limited = (
                    "429" in message
                    or "rate limit" in message
                    or "tokens per minute" in message
                    or "requests per minute" in message
                )
                if not limited or attempt + 1 >= attempts:
                    raise
                wait_seconds = _retry_after_seconds(exc, attempt)
                time.sleep(wait_seconds)
                # Se a espera atravessar a janela móvel, reservar novamente o TPM
                # antes da próxima tentativa para não liberar consumo recém-feito.
                if time.monotonic() - reservation_at >= 60.0:
                    _reserve_budget(estimated_tokens, safe_budget, interval)
                    reservation_at = _RESERVATIONS[-1][0]
        raise RuntimeError("A Groq não concluiu a chamada após as tentativas configuradas.")


def reset_limiter_for_tests() -> None:
    global _LAST_CALL_AT
    with _LOCK:
        _RESERVATIONS.clear()
        _LAST_CALL_AT = 0.0
