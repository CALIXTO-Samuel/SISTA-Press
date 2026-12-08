from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .groq_service import transcribe_audio

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")

app = FastAPI(
    title="SISTA Press API",
    version="0.1.0",
    description="API local para apoio à cobertura jornalística.",
)

origins = [
    item.strip()
    for item in os.getenv("CORS_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173").split(",")
    if item.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type"],
)


class HealthResponse(BaseModel):
    status: str
    app: str
    groq_configured: bool


@app.get("/api/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        app="SISTA Press",
        groq_configured=bool(os.getenv("GROQ_API_KEY")),
    )


@app.get("/api/config")
def public_config() -> dict[str, str | bool]:
    """Retorna somente estado público; nunca expõe segredos."""
    return {
        "app_name": "SISTA Press",
        "version": "0.1.0",
        "groq_configured": bool(os.getenv("GROQ_API_KEY")),
    }


@app.post("/api/transcription/file")
async def transcription_file(file: UploadFile = File(...)) -> dict:
    """Transcreve um arquivo de áudio via Groq.

    O limite inicial de upload é 24 MiB. A gravação contínua e o envio
    segmentado serão implementados em uma etapa posterior.
    """
    if not os.getenv("GROQ_API_KEY"):
        raise HTTPException(
            status_code=503,
            detail="Groq não configurada. Adicione GROQ_API_KEY ao arquivo .env local.",
        )

    filename = file.filename or "audio"
    extension = Path(filename).suffix.lower()
    allowed = {".mp3", ".mp4", ".mpeg", ".mpga", ".m4a", ".wav", ".webm", ".ogg", ".flac"}
    if extension not in allowed:
        raise HTTPException(status_code=415, detail="Formato de áudio não suportado.")

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="O arquivo está vazio.")
    if len(data) > 24 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="O arquivo excede o limite inicial de 24 MiB.")

    try:
        return transcribe_audio(filename, data)
    except Exception as exc:
        # Não devolver mensagens internas do SDK, que podem conter detalhes do serviço.
        raise HTTPException(
            status_code=502,
            detail="Não foi possível concluir a transcrição pela Groq. Verifique a conexão, o modelo e a configuração.",
        ) from exc
