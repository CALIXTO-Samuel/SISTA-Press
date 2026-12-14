from __future__ import annotations

import hashlib
import os
from pathlib import Path
from threading import Lock
from typing import Any, Literal

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import database, jobs
from .groq_service import analyze_note, analyze_transcription, create_consolidated_text, create_overall_consolidated_text, transcribe_audio
from .research_service import investigate_session
from .edition_context import EDITION_CONTEXT

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(Path(os.getenv("SISTA_ENV_FILE", str(ROOT / ".env"))))

app = FastAPI(
    title="SISTA Press API",
    version="0.21.0",
    description="API local para apoio à cobertura jornalística.",
)

# A investigação usa o mesmo gerenciador persistente das demais tarefas demoradas.
_INVESTIGATION_LOCK = Lock()
_INVESTIGATION_JOBS: dict[str, str] = {}


def _start_investigation_job(session_id: str, force: bool = False) -> dict[str, Any]:
    with _INVESTIGATION_LOCK:
        current_id = _INVESTIGATION_JOBS.get(session_id)
        current = jobs.get(current_id) if current_id else None
        if current and current.get("status") in {"queued", "running"}:
            return current
        task = jobs.submit(
            "investigacao",
            session_id,
            lambda: investigate_session(session_id, force=force),
        )
        _INVESTIGATION_JOBS[session_id] = task["job_id"]
        return task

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


class SessionCreate(BaseModel):
    title: str = Field(default="Nova cobertura", min_length=1, max_length=180)
    event: str = Field(default="", max_length=180)


class SpeakerCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    role: str = Field(default="", max_length=160)


class SpeakerAssignments(BaseModel):
    assignments: dict[int, str] = Field(default_factory=dict)


class ReportPayload(BaseModel):
    report: dict[str, Any]


class NoteCreate(BaseModel):
    category: Literal["relato", "observacao", "percepcao", "duvida", "outro"] = "observacao"
    content: str = Field(min_length=3, max_length=10000)


class NoteUpdate(BaseModel):
    category: Literal["relato", "observacao", "percepcao", "duvida", "outro"] = "observacao"
    content: str = Field(min_length=3, max_length=10000)


class ClaimPayload(BaseModel):
    transcription_id: str | None = None
    segment_index: int | None = Field(default=None, ge=0)
    exact_quote: str = Field(default="", max_length=5000)
    normalized_claim: str = Field(min_length=3, max_length=5000)
    speaker: str = Field(default="", max_length=240)
    status: Literal["Confirmada", "Contradita", "Divergente", "Não verificada", "Opinião"] = "Não verificada"
    confidence: Literal["", "Baixa", "Média", "Alta"] = ""
    rationale: str = Field(default="", max_length=5000)
    editorial_notes: str = Field(default="", max_length=5000)


class EvidencePayload(BaseModel):
    claim_id: str | None = None
    title: str = Field(min_length=2, max_length=500)
    institution: str = Field(default="", max_length=300)
    author: str = Field(default="", max_length=240)
    url: str = Field(default="", max_length=2000)
    publication_date: str = Field(default="", max_length=80)
    accessed_at: str = Field(default="", max_length=80)
    excerpt: str = Field(default="", max_length=10000)
    page_section: str = Field(default="", max_length=500)
    relation: Literal["A favor", "Contrária", "Contexto", "Neutra"] = "Contexto"
    notes: str = Field(default="", max_length=5000)


class ManualTranscriptionPayload(BaseModel):
    filename: str = Field(default="Transcrição manual", max_length=180)
    text: str = Field(min_length=3, max_length=100000)


@app.on_event("startup")
def startup() -> None:
    database.initialize()
    jobs.initialize()


@app.get("/api/jobs")
def background_jobs_list() -> list[dict[str, Any]]:
    return jobs.list_jobs()


@app.get("/api/jobs/{job_id}")
def background_job_get(job_id: str) -> dict[str, Any]:
    result = jobs.get(job_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Tarefa não encontrada.")
    return result


@app.get("/api/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok", app="SISTA Press",
                          groq_configured=bool(os.getenv("GROQ_API_KEY")))


@app.get("/api/config")
def public_config() -> dict[str, Any]:
    return {"app_name": "SISTA Press", "version": "0.21.0",
            "groq_configured": bool(os.getenv("GROQ_API_KEY")),
            "edition": EDITION_CONTEXT}


@app.get("/api/sessions")
def sessions_list() -> list[dict[str, Any]]:
    return database.list_sessions()


@app.post("/api/sessions")
def sessions_create(payload: SessionCreate) -> dict[str, Any]:
    return database.create_session(payload.title.strip(), payload.event.strip())


@app.delete("/api/sessions/{session_id}")
def sessions_delete(session_id: str) -> dict[str, bool]:
    try:
        deleted = database.delete_session(session_id)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    if not deleted:
        raise HTTPException(status_code=404, detail="Seção não encontrada.")
    return {"deleted": True}


@app.get("/api/sessions/{session_id}")
def sessions_get(session_id: str) -> dict[str, Any]:
    result = database.get_session(session_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return result


@app.get("/api/sessions/{session_id}/speakers")
def speakers_list(session_id: str) -> list[dict[str, Any]]:
    result = database.list_speakers(session_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return result


@app.post("/api/sessions/{session_id}/speakers")
def speakers_create(session_id: str, payload: SpeakerCreate) -> dict[str, Any]:
    try:
        result = database.create_speaker(session_id, payload.name, payload.role)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if result is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return result


@app.delete("/api/sessions/{session_id}/speakers/{speaker_id}")
def speakers_delete(session_id: str, speaker_id: str) -> dict[str, bool]:
    if not database.delete_speaker(session_id, speaker_id):
        raise HTTPException(status_code=404, detail="Falante não encontrado.")
    return {"deleted": True}


@app.put("/api/sessions/{session_id}/transcriptions/{transcription_id}/speakers")
def transcription_speakers_assign(
    session_id: str, transcription_id: str, payload: SpeakerAssignments
) -> dict[str, Any]:
    try:
        result = database.assign_transcription_speakers(
            session_id, transcription_id, payload.assignments
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if result is None:
        raise HTTPException(status_code=404, detail="Transcrição não encontrada nesta sessão.")
    return result


@app.put("/api/sessions/{session_id}/report")
def sessions_update_report(session_id: str, payload: ReportPayload) -> dict[str, bool]:
    if not database.update_report(session_id, payload.report):
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return {"saved": True}


@app.get("/api/sessions/{session_id}/revisions")
def sessions_revisions(session_id: str) -> list[dict[str, Any]]:
    result = database.list_editorial_revisions(session_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return result


@app.post("/api/sessions/{session_id}/revisions/{revision_id}/restore")
def sessions_restore_revision(session_id: str, revision_id: str) -> dict[str, Any]:
    result = database.restore_editorial_revision(session_id, revision_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Versão ou sessão não encontrada.")
    return result


@app.post("/api/sessions/{session_id}/transcriptions")
def sessions_save_transcription(session_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    filename = str(payload.get("filename") or "audio")
    result = database.save_transcription(session_id, filename, payload)
    if result is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return result


@app.post("/api/transcription/file", status_code=202)
async def transcription_file(
    file: UploadFile = File(...),
    session_id: str | None = Form(default=None),
) -> dict[str, Any]:
    if not os.getenv("GROQ_API_KEY"):
        raise HTTPException(status_code=503,
                            detail="Groq não configurada. Adicione GROQ_API_KEY ao arquivo .env local.")

    filename = Path(file.filename or "audio").name
    extension = Path(filename).suffix.lower()
    allowed = {".mp3", ".mp4", ".mpeg", ".mpga", ".m4a", ".wav", ".webm", ".ogg", ".flac"}
    if extension not in allowed:
        raise HTTPException(status_code=415, detail="Formato de áudio não suportado.")

    max_upload_bytes = 95 * 1024 * 1024
    data = await file.read(max_upload_bytes + 1)
    if not data:
        raise HTTPException(status_code=400, detail="O arquivo está vazio.")
    if len(data) > max_upload_bytes:
        raise HTTPException(status_code=413, detail="O arquivo excede o limite seguro de 95 MiB aceito pelo SISTA Press.")
    if session_id and database.get_session(session_id) is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")

    mime_type = file.content_type or "application/octet-stream"

    def work() -> dict[str, Any]:
        result = transcribe_audio(filename, data)
        if session_id:
            saved = database.save_transcription(session_id, filename, result)
            if saved is None:
                raise RuntimeError("A sessão foi removida antes de salvar a transcrição.")
            result["saved_transcription_id"] = saved["id"]
            try:
                audio_record = database.save_audio_file(
                    session_id, saved["id"], filename, data, mime_type
                )
            except Exception:
                database.delete_transcription(session_id, saved["id"])
                raise RuntimeError("A transcrição foi processada, mas não foi possível guardar o áudio no SISTA Press.")
            if audio_record is None:
                database.delete_transcription(session_id, saved["id"])
                raise RuntimeError("Sessão ou transcrição não encontrada ao salvar o áudio.")
            result["saved_audio_id"] = audio_record["id"]
            # A investigação é enfileirada no backend, não pela aba do navegador.
            # Assim, atualizar a página durante a transcrição não interrompe o fluxo.
            investigation = _start_investigation_job(session_id)
            result["investigation_job_id"] = investigation.get("job_id", "")
        return result

    return jobs.submit("transcricao_audio", session_id, work, dedupe_key=f"transcricao:{session_id}:{hashlib.sha256(data).hexdigest()}")


@app.post("/api/sessions/{session_id}/transcriptions/manual")
def sessions_save_manual_transcription(
    session_id: str, payload: ManualTranscriptionPayload
) -> dict[str, Any]:
    """Salva uma transcrição fornecida em texto, sem exigir arquivo de áudio ou Groq."""
    original_text = payload.text.strip()
    if len(original_text) < 3:
        raise HTTPException(status_code=422, detail="A transcrição precisa ter pelo menos três caracteres.")

    # Cada linha não vazia vira uma unidade de referência. Rótulos explícitos
    # como "Moderador:" e "Debatedor a favor 1:" permanecem no texto literal.
    segments = [
        {"start": None, "end": None, "text": line.strip()}
        for line in original_text.splitlines()
        if line.strip()
    ]
    if not segments:
        segments = [{"start": None, "end": None, "text": original_text}]

    filename = payload.filename.strip() or "Transcrição manual"
    if not filename.lower().endswith(".txt"):
        filename += ".txt"
    result = database.save_transcription(
        session_id,
        filename,
        {
            "model": "Texto fornecido manualmente",
            "language": "pt",
            "duration": None,
            "text": original_text,
            "segments": segments,
        },
    )
    if result is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    result["source"] = "manual"
    if os.getenv("GROQ_API_KEY"):
        investigation = _start_investigation_job(session_id)
        result["investigation_job_id"] = investigation.get("job_id", "")
    return result


@app.delete("/api/sessions/{session_id}/transcriptions/{transcription_id}")
def transcription_delete(session_id: str, transcription_id: str) -> dict[str, bool]:
    if not database.delete_transcription(session_id, transcription_id):
        raise HTTPException(status_code=404, detail="Transcrição não encontrada nesta sessão.")
    return {"deleted": True}


@app.delete("/api/sessions/{session_id}/audio/{audio_id}")
def audio_delete(session_id: str, audio_id: str) -> dict[str, bool]:
    if not database.delete_audio_file(session_id, audio_id):
        raise HTTPException(status_code=404, detail="Áudio não encontrado nesta sessão.")
    return {"deleted": True}


@app.post("/api/sessions/{session_id}/transcriptions/{transcription_id}/analyze", status_code=202)
def transcriptions_analyze(session_id: str, transcription_id: str) -> dict[str, Any]:
    if not os.getenv("GROQ_API_KEY"):
        raise HTTPException(status_code=503, detail="Groq não está configurada no backend.")
    session = database.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    transcript = next(
        (item for item in session["transcriptions"] if item["id"] == transcription_id),
        None,
    )
    if transcript is None:
        raise HTTPException(status_code=404, detail="Transcrição não encontrada nesta sessão.")
    existing_analysis = (transcript.get("analysis") or {}).get("analysis") or {}
    resume_state = existing_analysis if existing_analysis.get("analysis_complete") is False else None
    transcript_text = transcript["text"]
    segments = transcript.get("segments", [])
    def work() -> dict[str, Any]:
        analysis = analyze_transcription(
            transcript_text,
            segments,
            resume_state=resume_state,
            checkpoint_callback=lambda checkpoint: database.save_transcription_analysis(
                transcription_id, checkpoint
            ),
        )
        saved = database.save_transcription_analysis(transcription_id, analysis)
        if saved is None:
            raise RuntimeError("A transcrição foi removida antes de salvar a análise.")
        return saved
    return jobs.submit("analise_transcricao", session_id, work, dedupe_key=f"analise_transcricao:{transcription_id}:{hashlib.sha256(transcript_text.encode()).hexdigest()}")


@app.post("/api/coverage/consolidate", status_code=202)
def coverage_consolidate() -> dict[str, Any]:
    """Enfileira o relatório geral; a geração continua mesmo se a equipe trocar de aba."""
    if not os.getenv("GROQ_API_KEY"):
        raise HTTPException(status_code=503, detail="Groq não está configurada no backend.")
    sections = []
    for item in database.list_sessions():
        section = database.get_session(item["id"])
        if section is None:
            continue
        section["notes"] = database.list_notes(item["id"]) or []
        section["claims"] = database.list_claims(item["id"]) or []
        section["evidence"] = database.list_evidence(item["id"]) or []
        sections.append(section)
    if not sections:
        raise HTTPException(status_code=404, detail="Nenhuma seção foi encontrada.")
    def work() -> dict[str, Any]:
        content = create_overall_consolidated_text(sections)
        return {"content": content, "sections_included": len(sections), "updated_at": database.now()}
    return jobs.submit(
        "relatorio_geral", None, work,
        dedupe_key=f"relatorio_geral:{hashlib.sha256(repr(sections).encode()).hexdigest()}",
    )


@app.post("/api/sessions/{session_id}/consolidate", status_code=202)
def sessions_consolidate(session_id: str) -> dict[str, Any]:
    if not os.getenv("GROQ_API_KEY"):
        raise HTTPException(status_code=503, detail="Groq não está configurada no backend.")
    session = database.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    notes = database.list_notes(session_id) or []
    report_payload = dict(session.get("report") or {})
    report_payload["afirmacoes_investigadas"] = database.list_claims(session_id) or []
    report_payload["fontes_evidencia"] = database.list_evidence(session_id) or []
    transcripts = session["transcriptions"]
    def work() -> dict[str, Any]:
        content = create_consolidated_text(report_payload, transcripts, notes)
        if not database.save_consolidated_text(session_id, content):
            raise RuntimeError("A sessão foi removida antes de salvar o texto consolidado.")
        return {"content": content, "updated_at": database.now()}
    return jobs.submit("texto_da_secao", session_id, work, dedupe_key=f"texto_da_secao:{session_id}:{hashlib.sha256(repr((report_payload, transcripts, notes)).encode()).hexdigest()}")


@app.put("/api/sessions/{session_id}/consolidated-text")
def sessions_save_consolidated(session_id: str, payload: dict[str, str]) -> dict[str, bool]:
    content = payload.get("content", "")
    if len(content) > 100000:
        raise HTTPException(status_code=413, detail="O texto excede o limite de 100.000 caracteres.")
    if not database.save_consolidated_text(session_id, content):
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return {"saved": True}


@app.delete("/api/sessions/{session_id}/ai-analyses")
def sessions_delete_ai_analyses(session_id: str) -> dict[str, bool]:
    if not database.delete_session_ai_analyses(session_id):
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return {"deleted": True}


@app.get("/api/sessions/{session_id}/notes")
def notes_list(session_id: str) -> list[dict[str, Any]]:
    result = database.list_notes(session_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return result


@app.post("/api/sessions/{session_id}/notes")
def notes_create(session_id: str, payload: NoteCreate) -> dict[str, Any]:
    content = payload.content.strip()
    if len(content) < 3:
        raise HTTPException(status_code=422, detail="A anotação precisa ter pelo menos três caracteres úteis.")
    result = database.create_note(
        session_id,
        payload.category,
        content,
    )
    if result is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return result


@app.put("/api/sessions/{session_id}/notes/{note_id}")
def notes_update(session_id: str, note_id: str, payload: NoteUpdate) -> dict[str, Any]:
    content = payload.content.strip()
    if len(content) < 3:
        raise HTTPException(status_code=422, detail="A anotação precisa ter pelo menos três caracteres úteis.")
    result = database.update_note(session_id, note_id, payload.category, content)
    if result is None:
        raise HTTPException(status_code=404, detail="Anotação não encontrada nesta sessão.")
    return result


@app.delete("/api/sessions/{session_id}/notes/{note_id}")
def notes_delete(session_id: str, note_id: str) -> dict[str, bool]:
    if not database.delete_note(session_id, note_id):
        raise HTTPException(status_code=404, detail="Anotação não encontrada nesta sessão.")
    return {"deleted": True}


@app.post("/api/sessions/{session_id}/notes/{note_id}/analyze", status_code=202)
def notes_analyze(session_id: str, note_id: str) -> dict[str, Any]:
    if not os.getenv("GROQ_API_KEY"):
        raise HTTPException(status_code=503, detail="Groq não está configurada no backend.")
    notes = database.list_notes(session_id)
    if notes is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    note = next((item for item in notes if item["id"] == note_id), None)
    if note is None:
        raise HTTPException(status_code=404, detail="Anotação não encontrada nesta sessão.")
    original_content, category = note["content"], note["category"]
    def work() -> dict[str, Any]:
        analysis = analyze_note(original_content, category)
        saved = database.save_note_analysis(note_id, analysis)
        if saved is None:
            raise RuntimeError("A anotação foi removida antes de salvar a análise.")
        return saved
    return jobs.submit("analise_anotacao", session_id, work, dedupe_key=f"analise_anotacao:{note_id}:{hashlib.sha256(original_content.encode()).hexdigest()}")



@app.post("/api/sessions/{session_id}/investigate", status_code=202)
def session_investigate(session_id: str, force: bool = False) -> dict[str, Any]:
    """Inicia a investigação em segundo plano e retorna sem prender a interface."""
    if not os.getenv("GROQ_API_KEY"):
        raise HTTPException(status_code=503, detail="Configure GROQ_API_KEY para ativar a investigação automática.")
    if database.get_session(session_id) is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return _start_investigation_job(session_id, force=force)


@app.get("/api/sessions/{session_id}/investigation-status")
def session_investigation_status(session_id: str) -> dict[str, Any]:
    if database.get_session(session_id) is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    with _INVESTIGATION_LOCK:
        current_id = _INVESTIGATION_JOBS.get(session_id)
        job = jobs.get(current_id) if current_id else None
        if job is None:
            job = next(
                (item for item in jobs.list_jobs(100)
                 if item.get("session_id") == session_id and item.get("kind") == "investigacao"),
                None,
            )
        if job is None:
            job = {"job_id": "", "status": "idle", "result": None, "error": ""}
        else:
            _INVESTIGATION_JOBS[session_id] = job["job_id"]
    claims = database.list_claims(session_id) or []
    evidence = database.list_evidence(session_id) or []
    job["progress"] = {
        "claims_total": len(claims),
        "claims_researched": sum(1 for item in claims if item.get("research_status") == "Concluída"),
        "claims_pending": sum(1 for item in claims if item.get("research_status") not in {"Concluída", "Não aplicável"}),
        "evidence_total": len(evidence),
    }
    return job


@app.get("/api/sessions/{session_id}/claims")
def claims_list(session_id: str) -> list[dict[str, Any]]:
    result = database.list_claims(session_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return result


@app.post("/api/sessions/{session_id}/claims")
def claims_create(session_id: str, payload: ClaimPayload) -> dict[str, Any]:
    try:
        result = database.create_claim(session_id, payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if result is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return result


@app.put("/api/sessions/{session_id}/claims/{claim_id}")
def claims_update(session_id: str, claim_id: str, payload: ClaimPayload) -> dict[str, Any]:
    try:
        result = database.update_claim(session_id, claim_id, payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if result is None:
        raise HTTPException(status_code=404, detail="Afirmação não encontrada nesta sessão.")
    return result


@app.delete("/api/sessions/{session_id}/claims/{claim_id}")
def claims_delete(session_id: str, claim_id: str) -> dict[str, bool]:
    if not database.delete_claim(session_id, claim_id):
        raise HTTPException(status_code=404, detail="Afirmação não encontrada nesta sessão.")
    return {"deleted": True}


@app.get("/api/sessions/{session_id}/evidence")
def evidence_list(session_id: str) -> list[dict[str, Any]]:
    result = database.list_evidence(session_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return result


@app.post("/api/sessions/{session_id}/evidence")
def evidence_create(session_id: str, payload: EvidencePayload) -> dict[str, Any]:
    try:
        result = database.create_evidence(session_id, payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if result is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return result


@app.put("/api/sessions/{session_id}/evidence/{evidence_id}")
def evidence_update(session_id: str, evidence_id: str, payload: EvidencePayload) -> dict[str, Any]:
    try:
        result = database.update_evidence(session_id, evidence_id, payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if result is None:
        raise HTTPException(status_code=404, detail="Evidência não encontrada nesta sessão.")
    return result


@app.delete("/api/sessions/{session_id}/evidence/{evidence_id}")
def evidence_delete(session_id: str, evidence_id: str) -> dict[str, bool]:
    if not database.delete_evidence(session_id, evidence_id):
        raise HTTPException(status_code=404, detail="Evidência não encontrada nesta sessão.")
    return {"deleted": True}


# In the packaged macOS app, FastAPI also serves the built React interface.
# API routes above retain priority; the static mount is deliberately registered last.
_frontend_dist = os.getenv("SISTA_FRONTEND_DIST", "").strip()
if _frontend_dist and Path(_frontend_dist).is_dir():
    app.mount("/", StaticFiles(directory=_frontend_dist, html=True), name="frontend")
