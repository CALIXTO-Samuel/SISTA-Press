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
    limit = max(1, int(os.getenv("SISTA_GROQ_TPM_LIMIT", "8000")))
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


def _is_json_format_validation_error(exc: Exception) -> bool:
    """Detecta rejeição do modo JSON pelo gateway, sem confundir com JSON inválido gerado pelo modelo."""
    message = str(exc).lower()
    status = getattr(exc, "status_code", None)
    return (
        status == 400
        or "json_validate_failed" in message
        or "failed to validate json" in message
    ) and ("json_validate_failed" in message or "failed to validate json" in message)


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
    """Fila global com reserva TPM, retentativa de 429 e fallback controlado do modo JSON."""
    limit, factor, interval, attempts = _settings()
    safe_budget = max(1, int(limit * factor))
    estimated_tokens = estimate_request_tokens(kwargs)

    # Serializa a reserva e a chamada para que módulos diferentes compartilhem a mesma cota.
    with _LOCK:
        _reserve_budget(estimated_tokens, safe_budget, interval)
        reservation_at = _RESERVATIONS[-1][0]
        request_kwargs = dict(kwargs)
        json_mode_fallback_used = False
        rate_limit_attempt = 0

        while rate_limit_attempt < attempts:
            try:
                response = client.chat.completions.create(**request_kwargs)
                usage = getattr(response, "usage", None)
                if usage is not None and _RESERVATIONS:
                    prompt = getattr(usage, "prompt_tokens", None)
                    completion = getattr(usage, "completion_tokens", None)
                    if isinstance(prompt, int) and isinstance(completion, int):
                        created_at, _ = _RESERVATIONS[-1]
                        _RESERVATIONS[-1] = (created_at, max(1, prompt + completion))
                return response
            except Exception as exc:
                if not json_mode_fallback_used and request_kwargs.get("response_format") and _is_json_format_validation_error(exc):
                    # Os prompts do SISTA já exigem JSON explicitamente. O parser e a validação
                    # estrutural no serviço continuam obrigatórios após este fallback.
                    request_kwargs.pop("response_format", None)
                    json_mode_fallback_used = True
                    continue

                message = str(exc).lower()
                limited = (
                    "429" in message
                    or "rate limit" in message
                    or "tokens per minute" in message
                    or "requests per minute" in message
                )
                if not limited:
                    raise
                rate_limit_attempt += 1
                if rate_limit_attempt >= attempts:
                    raise
                time.sleep(_retry_after_seconds(exc, rate_limit_attempt - 1))
                if time.monotonic() - reservation_at >= 60.0:
                    _reserve_budget(estimated_tokens, safe_budget, interval)
                    reservation_at = _RESERVATIONS[-1][0]

        raise RuntimeError("A Groq não concluiu a chamada após as tentativas configuradas.")


def reset_limiter_for_tests() -> None:
    global _LAST_CALL_AT
    with _LOCK:
        _RESERVATIONS.clear()
        _LAST_CALL_AT = 0.0
