from __future__ import annotations

import json
from concurrent.futures import ThreadPoolExecutor
from threading import Lock, local
from typing import Any, Callable
from uuid import uuid4

from . import database

_executor = ThreadPoolExecutor(max_workers=3, thread_name_prefix="sista-jobs")
_lock = Lock()
_current_job = local()


def initialize() -> None:
    with database.connect() as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS background_jobs (
                id TEXT PRIMARY KEY,
                kind TEXT NOT NULL,
                session_id TEXT,
                idempotency_key TEXT,
                status TEXT NOT NULL,
                progress INTEGER NOT NULL DEFAULT 0,
                stage TEXT NOT NULL DEFAULT '',
                result_json TEXT,
                error TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                started_at TEXT,
                finished_at TEXT
            )
        """)
        db.execute("CREATE INDEX IF NOT EXISTS idx_background_jobs_status ON background_jobs(status, created_at)")
        columns = {row["name"] for row in db.execute("PRAGMA table_info(background_jobs)").fetchall()}
        if "idempotency_key" not in columns:
            db.execute("ALTER TABLE background_jobs ADD COLUMN idempotency_key TEXT")
        db.execute("CREATE INDEX IF NOT EXISTS idx_background_jobs_idempotency ON background_jobs(idempotency_key,status)")
        # A process restart cannot safely resume a request to an external AI provider.
        # Preserve its record and make the interruption explicit instead of duplicating cost.
        db.execute("""
            UPDATE background_jobs
            SET status='interrupted',
                error='O servidor foi reiniciado antes da conclusão. Confira os registros e inicie novamente se necessário.',
                finished_at=?
            WHERE status IN ('queued','running')
        """, (database.now(),))


def progress(percent: int, stage: str) -> None:
    job_id = getattr(_current_job, "job_id", None)
    if not job_id:
        return
    with database.connect() as db:
        db.execute(
            "UPDATE background_jobs SET progress=MAX(progress,?),stage=? WHERE id=? AND status='running'",
            (max(0, min(99, int(percent))), str(stage)[:180], job_id),
        )


def _update(job_id: str, **values: Any) -> None:
    allowed = {"status", "progress", "stage", "result_json", "error", "started_at", "finished_at"}
    fields = [(key, value) for key, value in values.items() if key in allowed]
    if not fields:
        return
    assignments = ", ".join(f"{key}=?" for key, _ in fields)
    with database.connect() as db:
        db.execute(f"UPDATE background_jobs SET {assignments} WHERE id=?",
                   [value for _, value in fields] + [job_id])


def _run(job_id: str, work: Callable[[], Any]) -> None:
    _current_job.job_id = job_id
    _update(job_id, status="running", stage="Iniciando processamento", started_at=database.now(), progress=2)
    try:
        result = work()
        _update(job_id, status="completed", stage="Concluído", progress=100,
                result_json=json.dumps(result, ensure_ascii=False, default=str),
                error="", finished_at=database.now())
    except Exception as exc:
        _update(job_id, status="failed", stage="Falha no processamento",
                error=(str(exc).strip() or "Falha inesperada.")[:1200],
                finished_at=database.now())
    finally:
        _current_job.job_id = None


def submit(kind: str, session_id: str | None, work: Callable[[], Any], dedupe_key: str | None = None) -> dict[str, Any]:
    job_id = str(uuid4())
    with _lock:
        with database.connect() as db:
            if dedupe_key:
                existing = db.execute(
                    "SELECT * FROM background_jobs WHERE idempotency_key=? AND status IN ('queued','running') ORDER BY created_at DESC LIMIT 1",
                    (dedupe_key,),
                ).fetchone()
                if existing:
                    return _row(existing)
            db.execute("""
                INSERT INTO background_jobs
                (id,kind,session_id,idempotency_key,status,progress,stage,created_at)
                VALUES(?,?,?,?,'queued',0,'Na fila',?)
            """, (job_id, kind, session_id, dedupe_key, database.now()))
        _executor.submit(_run, job_id, work)
    return get(job_id) or {"job_id": job_id, "status": "queued"}


def _row(row: Any) -> dict[str, Any]:
    item = dict(row)
    raw = item.pop("result_json", None)
    try:
        item["result"] = json.loads(raw) if raw else None
    except (TypeError, ValueError):
        item["result"] = None
        item["status"] = "failed"
        item["error"] = "O resultado armazenado não pôde ser interpretado."
    item["job_id"] = item.pop("id")
    return item


def get(job_id: str) -> dict[str, Any] | None:
    with database.connect() as db:
        row = db.execute("SELECT * FROM background_jobs WHERE id=?", (job_id,)).fetchone()
    return _row(row) if row else None


def list_jobs(limit: int = 30) -> list[dict[str, Any]]:
    with database.connect() as db:
        rows = db.execute(
            "SELECT * FROM background_jobs ORDER BY created_at DESC LIMIT ?",
            (max(1, min(limit, 100)),)
        ).fetchall()
    return [_row(row) for row in rows]
