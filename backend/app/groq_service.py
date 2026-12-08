from __future__ import annotations

import os
from typing import Any

from groq import Groq


def transcribe_audio(
    filename: str,
    audio_bytes: bytes,
) -> dict[str, Any]:
    """Transcreve um arquivo enviado pelo usuário usando a API Groq.

    Esta primeira integração processa arquivos/segmentos enviados; não é,
    por si só, uma conexão de áudio contínua em WebSocket.
    """
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise RuntimeError("GROQ_API_KEY não está configurada no backend.")

    client = Groq(api_key=api_key)
    model = os.getenv("GROQ_TRANSCRIPTION_MODEL", "whisper-large-v3-turbo")

    result = client.audio.transcriptions.create(
        file=(filename, audio_bytes),
        model=model,
        language="pt",
        response_format="verbose_json",
        timestamp_granularities=["segment"],
    )

    segments = []
    for item in getattr(result, "segments", []) or []:
        segments.append({
            "start": getattr(item, "start", None),
            "end": getattr(item, "end", None),
            "text": getattr(item, "text", ""),
        })

    return {
        "text": getattr(result, "text", ""),
        "language": getattr(result, "language", "pt"),
        "duration": getattr(result, "duration", None),
        "model": model,
        "segments": segments,
    }
