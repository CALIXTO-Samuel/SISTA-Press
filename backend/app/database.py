from __future__ import annotations

import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[2]


def _database_file() -> Path:
    configured = os.getenv("DATABASE_URL", "sqlite:///./storage/sista_press.db")
    if configured.startswith("sqlite:///"):
        raw = configured.removeprefix("sqlite:///")
        path = Path(raw)
        return path if path.is_absolute() else ROOT / path
    raise RuntimeError("Esta versão do SISTA Press utiliza SQLite local.")


def connect() -> sqlite3.Connection:
    path = _database_file()
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=15)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def initialize() -> None:
    with connect() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS sessions (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            event TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            report_json TEXT NOT NULL DEFAULT '{}'
        );
        CREATE TABLE IF NOT EXISTS transcriptions (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
            filename TEXT NOT NULL,
            model TEXT NOT NULL DEFAULT '',
            language TEXT NOT NULL DEFAULT 'pt',
            duration REAL,
            text TEXT NOT NULL,
            segments_json TEXT NOT NULL DEFAULT '[]',
            processing_json TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_transcriptions_session
            ON transcriptions(session_id, created_at);
        CREATE TABLE IF NOT EXISTS audio_files (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
            transcription_id TEXT NOT NULL UNIQUE REFERENCES transcriptions(id) ON DELETE CASCADE,
            filename TEXT NOT NULL,
            storage_path TEXT NOT NULL,
            mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
            size_bytes INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_audio_files_session
            ON audio_files(session_id, created_at);
        CREATE TABLE IF NOT EXISTS transcription_analyses (
            id TEXT PRIMARY KEY,
            transcription_id TEXT NOT NULL UNIQUE REFERENCES transcriptions(id) ON DELETE CASCADE,
            analysis_json TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notes (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
            author TEXT NOT NULL DEFAULT '',
            category TEXT NOT NULL DEFAULT 'observacao',
            content TEXT NOT NULL,
            ai_analysis_json TEXT NOT NULL DEFAULT '{}',
            analysis_status TEXT NOT NULL DEFAULT 'pending',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_notes_session
            ON notes(session_id, created_at);
        CREATE TABLE IF NOT EXISTS claims (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
            transcription_id TEXT REFERENCES transcriptions(id) ON DELETE SET NULL,
            segment_index INTEGER,
            exact_quote TEXT NOT NULL DEFAULT '',
            normalized_claim TEXT NOT NULL,
            speaker TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'Não verificada',
            confidence TEXT NOT NULL DEFAULT '',
            rationale TEXT NOT NULL DEFAULT '',
            editorial_notes TEXT NOT NULL DEFAULT '',
            source_note_id TEXT REFERENCES notes(id) ON DELETE SET NULL,
            research_status TEXT NOT NULL DEFAULT 'Pendente',
            research_query TEXT NOT NULL DEFAULT '',
            researched_at TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_claims_session ON claims(session_id, created_at);
        CREATE TABLE IF NOT EXISTS evidence (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
            claim_id TEXT REFERENCES claims(id) ON DELETE SET NULL,
            title TEXT NOT NULL,
            institution TEXT NOT NULL DEFAULT '',
            author TEXT NOT NULL DEFAULT '',
            url TEXT NOT NULL DEFAULT '',
            publication_date TEXT NOT NULL DEFAULT '',
            accessed_at TEXT NOT NULL DEFAULT '',
            excerpt TEXT NOT NULL DEFAULT '',
            page_section TEXT NOT NULL DEFAULT '',
            relation TEXT NOT NULL DEFAULT 'Contexto',
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_evidence_session ON evidence(session_id, created_at);
        CREATE INDEX IF NOT EXISTS idx_evidence_claim ON evidence(claim_id);
        CREATE TABLE IF NOT EXISTS editorial_revisions (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
            kind TEXT NOT NULL CHECK(kind IN ('report','consolidated')),
            content_json TEXT NOT NULL,
            label TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_editorial_revisions_session
            ON editorial_revisions(session_id, created_at);
        CREATE TABLE IF NOT EXISTS speakers (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE(session_id,name)
        );
        CREATE INDEX IF NOT EXISTS idx_speakers_session ON speakers(session_id,name);
        """)
        # Lightweight migrations for databases created by earlier SISTA Press versions.
        transcription_columns = {row["name"] for row in db.execute("PRAGMA table_info(transcriptions)").fetchall()}
        if "processing_json" not in transcription_columns:
            db.execute("ALTER TABLE transcriptions ADD COLUMN processing_json TEXT NOT NULL DEFAULT '{}'")
        claim_columns = {row["name"] for row in db.execute("PRAGMA table_info(claims)").fetchall()}
        migrations = {
            "source_note_id": "ALTER TABLE claims ADD COLUMN source_note_id TEXT REFERENCES notes(id) ON DELETE SET NULL",
            "research_status": "ALTER TABLE claims ADD COLUMN research_status TEXT NOT NULL DEFAULT 'Pendente'",
            "research_query": "ALTER TABLE claims ADD COLUMN research_query TEXT NOT NULL DEFAULT ''",
            "researched_at": "ALTER TABLE claims ADD COLUMN researched_at TEXT NOT NULL DEFAULT ''",
        }
        for column, statement in migrations.items():
            if column not in claim_columns:
                db.execute(statement)
        db.execute("CREATE INDEX IF NOT EXISTS idx_claims_note ON claims(source_note_id)")


def create_session(title: str, event: str) -> dict[str, Any]:
    session_id, timestamp = str(uuid4()), now()
    report = {"title": title, "event": event}
    with connect() as db:
        db.execute(
            "INSERT INTO sessions(id,title,event,created_at,updated_at,report_json) VALUES(?,?,?,?,?,?)",
            (session_id, title, event, timestamp, timestamp, json.dumps(report, ensure_ascii=False)),
        )
    return get_session(session_id)


def list_sessions() -> list[dict[str, Any]]:
    with connect() as db:
        rows = db.execute("""
            SELECT s.id, s.title, s.event, s.created_at, s.updated_at,
                   COUNT(t.id) AS transcription_count
            FROM sessions s LEFT JOIN transcriptions t ON t.session_id=s.id
            GROUP BY s.id ORDER BY s.updated_at DESC
        """).fetchall()
    return [dict(row) for row in rows]


def delete_session(session_id: str) -> bool:
    """Exclui uma sessão e todos os dados vinculados; remove também os áudios internos."""
    stored_paths: list[Path] = []
    audio_root = _audio_directory().resolve()
    with connect() as db:
        rows = db.execute(
            "SELECT storage_path FROM audio_files WHERE session_id=?", (session_id,)
        ).fetchall()
        for row in rows:
            stored_path = Path(row["storage_path"]).resolve()
            if audio_root not in stored_path.parents:
                raise RuntimeError("Caminho de áudio inválido; exclusão da sessão cancelada.")
            stored_paths.append(stored_path)
        cursor = db.execute("DELETE FROM sessions WHERE id=?", (session_id,))
    if cursor.rowcount:
        for stored_path in stored_paths:
            stored_path.unlink(missing_ok=True)
        for directory in {path.parent for path in stored_paths}:
            try:
                directory.rmdir()
            except OSError:
                pass
    return cursor.rowcount > 0


def get_session(session_id: str) -> dict[str, Any] | None:
    with connect() as db:
        row = db.execute("SELECT * FROM sessions WHERE id=?", (session_id,)).fetchone()
        if row is None:
            return None
        transcripts = db.execute(
            "SELECT * FROM transcriptions WHERE session_id=? ORDER BY created_at DESC",
            (session_id,),
        ).fetchall()
    result = dict(row)
    result["report"] = json.loads(result.pop("report_json") or "{}")
    result["audio_files"] = list_audio_files(session_id)
    result["transcriptions"] = []
    for item in transcripts:
        transcript = dict(item)
        transcript["segments"] = json.loads(transcript.pop("segments_json") or "[]")
        transcript["processing"] = json.loads(transcript.pop("processing_json", "{}") or "{}")
        analysis_row = db.execute(
            "SELECT * FROM transcription_analyses WHERE transcription_id=?",
            (transcript["id"],),
        ).fetchone()
        if analysis_row:
            analysis_item = dict(analysis_row)
            analysis_item["analysis"] = json.loads(analysis_item.pop("analysis_json") or "{}")
            transcript["analysis"] = analysis_item
        else:
            transcript["analysis"] = None
        result["transcriptions"].append(transcript)
    return result


def _save_revision(db: sqlite3.Connection, session_id: str, kind: str, content: Any, label: str) -> None:
    encoded = json.dumps(content, ensure_ascii=False, sort_keys=True)
    previous = db.execute(
        "SELECT content_json FROM editorial_revisions WHERE session_id=? AND kind=? ORDER BY created_at DESC LIMIT 1",
        (session_id, kind),
    ).fetchone()
    if previous and previous["content_json"] == encoded:
        return
    db.execute(
        "INSERT INTO editorial_revisions(id,session_id,kind,content_json,label,created_at) VALUES(?,?,?,?,?,?)",
        (str(uuid4()), session_id, kind, encoded, label[:160], now()),
    )


def update_report(session_id: str, report: dict[str, Any]) -> bool:
    title = str(report.get("title") or "Cobertura sem título").strip()
    event = str(report.get("event") or "").strip()
    with connect() as db:
        current = db.execute("SELECT report_json FROM sessions WHERE id=?", (session_id,)).fetchone()
        if current is None:
            return False
        old_report = json.loads(current["report_json"] or "{}")
        if old_report and old_report != report:
            _save_revision(db, session_id, "report", old_report, "Versão anterior das informações do relatório")
        cursor = db.execute(
            "UPDATE sessions SET title=?, event=?, report_json=?, updated_at=? WHERE id=?",
            (title, event, json.dumps(report, ensure_ascii=False), now(), session_id),
        )
    return cursor.rowcount > 0


def save_transcription(session_id: str, filename: str, data: dict[str, Any]) -> dict[str, Any] | None:
    transcript_id, timestamp = str(uuid4()), now()
    with connect() as db:
        exists = db.execute("SELECT 1 FROM sessions WHERE id=?", (session_id,)).fetchone()
        if not exists:
            return None
        db.execute("""
            INSERT INTO transcriptions
            (id,session_id,filename,model,language,duration,text,segments_json,processing_json,created_at)
            VALUES(?,?,?,?,?,?,?,?,?,?)
        """, (
            transcript_id, session_id, filename, data.get("model", ""),
            data.get("language", "pt"), data.get("duration"),
            data.get("text", ""),
            json.dumps(data.get("segments", []), ensure_ascii=False),
            json.dumps(data.get("processing", {}), ensure_ascii=False), timestamp,
        ))
        _invalidate_consolidated_text(db, session_id)
    return {"id": transcript_id, "session_id": session_id, "filename": filename,
            "model": data.get("model", ""), "language": data.get("language", "pt"),
            "duration": data.get("duration"), "text": data.get("text", ""),
            "segments": data.get("segments", []), "processing": data.get("processing", {}), "created_at": timestamp}


def _audio_directory() -> Path:
    return _database_file().parent / "audio"


def save_audio_file(
    session_id: str, transcription_id: str, filename: str, data: bytes, mime_type: str
) -> dict[str, Any] | None:
    """Guarda uma cópia gerenciada pelo SISTA Press, separada do arquivo baixado no Mac."""
    extension = Path(filename).suffix.lower()
    if extension not in {".mp3", ".mp4", ".mpeg", ".mpga", ".m4a", ".wav", ".webm", ".ogg", ".flac"}:
        extension = ".audio"
    audio_id = str(uuid4())
    directory = _audio_directory() / session_id
    directory.mkdir(parents=True, exist_ok=True)
    destination = directory / f"{audio_id}{extension}"
    destination.write_bytes(data)
    timestamp = now()
    try:
        with connect() as db:
            exists = db.execute(
                "SELECT 1 FROM transcriptions WHERE id=? AND session_id=?",
                (transcription_id, session_id),
            ).fetchone()
            if not exists:
                destination.unlink(missing_ok=True)
                return None
            db.execute(
                """INSERT INTO audio_files
                (id,session_id,transcription_id,filename,storage_path,mime_type,size_bytes,created_at)
                VALUES(?,?,?,?,?,?,?,?)""",
                (audio_id, session_id, transcription_id, Path(filename).name,
                 str(destination), mime_type, len(data), timestamp),
            )
    except Exception:
        destination.unlink(missing_ok=True)
        raise
    return {
        "id": audio_id, "session_id": session_id, "transcription_id": transcription_id,
        "filename": Path(filename).name, "mime_type": mime_type,
        "size_bytes": len(data), "created_at": timestamp,
    }


def list_audio_files(session_id: str) -> list[dict[str, Any]]:
    with connect() as db:
        rows = db.execute(
            """SELECT id,session_id,transcription_id,filename,mime_type,size_bytes,created_at
            FROM audio_files WHERE session_id=? ORDER BY created_at DESC""",
            (session_id,),
        ).fetchall()
    return [dict(row) for row in rows]


def delete_transcription(session_id: str, transcription_id: str) -> bool:
    stored_path: Path | None = None
    with connect() as db:
        audio = db.execute(
            "SELECT storage_path FROM audio_files WHERE transcription_id=? AND session_id=?",
            (transcription_id, session_id),
        ).fetchone()
        if audio is not None:
            stored_path = Path(audio["storage_path"]).resolve()
            if _audio_directory().resolve() not in stored_path.parents:
                raise RuntimeError("Caminho de áudio inválido; exclusão cancelada.")
        db.execute(
            "DELETE FROM evidence WHERE claim_id IN (SELECT id FROM claims WHERE transcription_id=?)",
            (transcription_id,),
        )
        db.execute("DELETE FROM claims WHERE transcription_id=? AND session_id=?", (transcription_id, session_id))
        cursor = db.execute(
            "DELETE FROM transcriptions WHERE id=? AND session_id=?",
            (transcription_id, session_id),
        )
        if cursor.rowcount:
            _invalidate_consolidated_text(db, session_id)
    if cursor.rowcount and stored_path is not None:
        stored_path.unlink(missing_ok=True)
    return cursor.rowcount > 0


def delete_audio_file(session_id: str, audio_id: str) -> bool:
    """Remove o áudio interno e todos os dados derivados da transcrição vinculada."""
    with connect() as db:
        row = db.execute(
            "SELECT storage_path,transcription_id FROM audio_files WHERE id=? AND session_id=?",
            (audio_id, session_id),
        ).fetchone()
        if row is None:
            return False
        stored_path = Path(row["storage_path"]).resolve()
        audio_root = _audio_directory().resolve()
        if audio_root not in stored_path.parents:
            raise RuntimeError("Caminho de áudio inválido; exclusão cancelada.")
        db.execute(
            "DELETE FROM evidence WHERE claim_id IN (SELECT id FROM claims WHERE transcription_id=?)",
            (row["transcription_id"],),
        )
        db.execute(
            "DELETE FROM claims WHERE transcription_id=? AND session_id=?",
            (row["transcription_id"], session_id),
        )
        db.execute("DELETE FROM transcriptions WHERE id=?", (row["transcription_id"],))
        _invalidate_consolidated_text(db, session_id)
    stored_path.unlink(missing_ok=True)
    try:
        session_dir = stored_path.parent
        session_dir.rmdir()
    except OSError:
        pass
    return True


def list_notes(session_id: str) -> list[dict[str, Any]] | None:
    with connect() as db:
        exists = db.execute("SELECT 1 FROM sessions WHERE id=?", (session_id,)).fetchone()
        if not exists:
            return None
        rows = db.execute(
            "SELECT * FROM notes WHERE session_id=? ORDER BY created_at DESC",
            (session_id,),
        ).fetchall()
    return [_note_row(row) for row in rows]


def _note_row(row: sqlite3.Row) -> dict[str, Any]:
    item = dict(row)
    item.pop("author", None)
    item["ai_analysis"] = json.loads(item.pop("ai_analysis_json") or "{}")
    return item


def create_note(session_id: str, category: str, content: str) -> dict[str, Any] | None:
    note_id, timestamp = str(uuid4()), now()
    with connect() as db:
        exists = db.execute("SELECT 1 FROM sessions WHERE id=?", (session_id,)).fetchone()
        if not exists:
            return None
        db.execute(
            """INSERT INTO notes
            (id,session_id,category,content,created_at,updated_at)
            VALUES(?,?,?,?,?,?)""",
            (note_id, session_id, category, content, timestamp, timestamp),
        )
        row = db.execute("SELECT * FROM notes WHERE id=?", (note_id,)).fetchone()
    return _note_row(row)


def _invalidate_consolidated_text(db: sqlite3.Connection, session_id: str) -> None:
    row = db.execute("SELECT report_json FROM sessions WHERE id=?", (session_id,)).fetchone()
    if row is None:
        return
    report = json.loads(row["report_json"] or "{}")
    report.pop("consolidated_text", None)
    report.pop("consolidated_updated_at", None)
    db.execute(
        "UPDATE sessions SET report_json=?, updated_at=? WHERE id=?",
        (json.dumps(report, ensure_ascii=False), now(), session_id),
    )


def update_note(session_id: str, note_id: str, category: str, content: str) -> dict[str, Any] | None:
    timestamp = now()
    with connect() as db:
        # Claims derived from the previous note text must not survive an edit.
        db.execute("DELETE FROM claims WHERE source_note_id=? AND session_id=?", (note_id, session_id))
        cursor = db.execute(
            """UPDATE notes SET category=?, content=?, ai_analysis_json='{}',
            analysis_status='pending', updated_at=? WHERE id=? AND session_id=?""",
            (category, content, timestamp, note_id, session_id),
        )
        if cursor.rowcount == 0:
            return None
        _invalidate_consolidated_text(db, session_id)
        row = db.execute("SELECT * FROM notes WHERE id=?", (note_id,)).fetchone()
    return _note_row(row)


def delete_note(session_id: str, note_id: str) -> bool:
    with connect() as db:
        db.execute("DELETE FROM claims WHERE source_note_id=? AND session_id=?", (note_id, session_id))
        cursor = db.execute(
            "DELETE FROM notes WHERE id=? AND session_id=?", (note_id, session_id)
        )
        if cursor.rowcount == 0:
            return False
        _invalidate_consolidated_text(db, session_id)
    return True


def save_note_analysis(note_id: str, analysis: dict[str, Any]) -> dict[str, Any] | None:
    timestamp = now()
    with connect() as db:
        cursor = db.execute(
            """UPDATE notes SET ai_analysis_json=?, analysis_status='analyzed',
            updated_at=? WHERE id=?""",
            (json.dumps(analysis, ensure_ascii=False), timestamp, note_id),
        )
        if cursor.rowcount == 0:
            return None
        row = db.execute("SELECT * FROM notes WHERE id=?", (note_id,)).fetchone()
    return _note_row(row)


def get_transcription_analysis(transcription_id: str) -> dict[str, Any] | None:
    with connect() as db:
        row = db.execute(
            "SELECT * FROM transcription_analyses WHERE transcription_id=?",
            (transcription_id,),
        ).fetchone()
    if row is None:
        return None
    item = dict(row)
    item["analysis"] = json.loads(item.pop("analysis_json") or "{}")
    return item


def save_transcription_analysis(transcription_id: str, analysis: dict[str, Any]) -> dict[str, Any] | None:
    timestamp = now()
    analysis_id = str(uuid4())
    with connect() as db:
        exists = db.execute(
            "SELECT 1 FROM transcriptions WHERE id=?", (transcription_id,)
        ).fetchone()
        if not exists:
            return None
        db.execute(
            """INSERT INTO transcription_analyses
            (id, transcription_id, analysis_json, created_at, updated_at)
            VALUES(?,?,?,?,?)
            ON CONFLICT(transcription_id) DO UPDATE SET
                analysis_json=excluded.analysis_json,
                updated_at=excluded.updated_at""",
            (analysis_id, transcription_id, json.dumps(analysis, ensure_ascii=False), timestamp, timestamp),
        )
    return get_transcription_analysis(transcription_id)


def save_consolidated_text(session_id: str, content: str) -> bool:
    with connect() as db:
        row = db.execute("SELECT report_json FROM sessions WHERE id=?", (session_id,)).fetchone()
        if row is None:
            return False
        report = json.loads(row["report_json"] or "{}")
        previous = report.get("consolidated_text")
        if previous and previous != content:
            _save_revision(db, session_id, "consolidated", previous, "Versão anterior do texto consolidado")
        report["consolidated_text"] = content
        report["consolidated_updated_at"] = now()
        db.execute(
            "UPDATE sessions SET report_json=?, updated_at=? WHERE id=?",
            (json.dumps(report, ensure_ascii=False), now(), session_id),
        )
    return True


def list_editorial_revisions(session_id: str, limit: int = 50) -> list[dict[str, Any]] | None:
    with connect() as db:
        exists = db.execute("SELECT 1 FROM sessions WHERE id=?", (session_id,)).fetchone()
        if not exists:
            return None
        rows = db.execute(
            "SELECT id,kind,label,created_at FROM editorial_revisions WHERE session_id=? ORDER BY created_at DESC LIMIT ?",
            (session_id, max(1, min(limit, 100))),
        ).fetchall()
    return [dict(row) for row in rows]


def restore_editorial_revision(session_id: str, revision_id: str) -> dict[str, Any] | None:
    with connect() as db:
        target = db.execute(
            "SELECT * FROM editorial_revisions WHERE id=? AND session_id=?",
            (revision_id, session_id),
        ).fetchone()
        current = db.execute(
            "SELECT report_json FROM sessions WHERE id=?", (session_id,)
        ).fetchone()
        if target is None or current is None:
            return None
        report = json.loads(current["report_json"] or "{}")
        if target["kind"] == "report":
            old = json.loads(target["content_json"])
            _save_revision(db, session_id, "report", report, "Versão salva antes de restaurar")
            db.execute(
                "UPDATE sessions SET title=?,event=?,report_json=?,updated_at=? WHERE id=?",
                (str(old.get("title") or "Cobertura sem título"),
                 str(old.get("event") or ""), json.dumps(old, ensure_ascii=False), now(), session_id),
            )
        else:
            old_text = report.get("consolidated_text", "")
            if old_text:
                _save_revision(db, session_id, "consolidated", old_text, "Texto salvo antes de restaurar")
            restored = json.loads(target["content_json"])
            report["consolidated_text"] = str(restored or "")
            report["consolidated_updated_at"] = now()
            db.execute(
                "UPDATE sessions SET report_json=?,updated_at=? WHERE id=?",
                (json.dumps(report, ensure_ascii=False), now(), session_id),
            )
    return {"restored": True, "kind": target["kind"]}


def delete_session_ai_analyses(session_id: str) -> bool:
    with connect() as db:
        exists = db.execute("SELECT 1 FROM sessions WHERE id=?", (session_id,)).fetchone()
        if not exists:
            return False
        db.execute(
            """DELETE FROM transcription_analyses
            WHERE transcription_id IN (SELECT id FROM transcriptions WHERE session_id=?)""",
            (session_id,),
        )
        db.execute(
            """UPDATE notes SET ai_analysis_json='{}', analysis_status='pending', updated_at=?
            WHERE session_id=?""",
            (now(), session_id),
        )
        session_row = db.execute("SELECT report_json FROM sessions WHERE id=?", (session_id,)).fetchone()
        report = json.loads(session_row["report_json"] or "{}")
        report.pop("consolidated_text", None)
        report.pop("consolidated_updated_at", None)
        db.execute(
            "UPDATE sessions SET report_json=?, updated_at=? WHERE id=?",
            (json.dumps(report, ensure_ascii=False), now(), session_id),
        )
    return True



def _claim_row(row: sqlite3.Row) -> dict[str, Any]:
    return dict(row)


def list_claims(session_id: str) -> list[dict[str, Any]] | None:
    with connect() as db:
        exists = db.execute("SELECT 1 FROM sessions WHERE id=?", (session_id,)).fetchone()
        if not exists:
            return None
        rows = db.execute(
            "SELECT * FROM claims WHERE session_id=? ORDER BY updated_at DESC",
            (session_id,),
        ).fetchall()
    return [_claim_row(row) for row in rows]


def create_claim(session_id: str, data: dict[str, Any]) -> dict[str, Any] | None:
    claim_id, timestamp = str(uuid4()), now()
    with connect() as db:
        exists = db.execute("SELECT 1 FROM sessions WHERE id=?", (session_id,)).fetchone()
        if not exists:
            return None
        transcription_id = data.get("transcription_id") or None
        source_note_id = data.get("source_note_id") or None
        if transcription_id:
            linked = db.execute(
                "SELECT 1 FROM transcriptions WHERE id=? AND session_id=?",
                (transcription_id, session_id),
            ).fetchone()
            if not linked:
                raise ValueError("A transcrição selecionada não pertence a esta sessão.")
        if source_note_id and not db.execute(
            "SELECT 1 FROM notes WHERE id=? AND session_id=?", (source_note_id, session_id)
        ).fetchone():
            raise ValueError("A anotação selecionada não pertence a esta sessão.")
        db.execute(
            """INSERT INTO claims
            (id,session_id,transcription_id,segment_index,exact_quote,normalized_claim,
             speaker,status,confidence,rationale,editorial_notes,source_note_id,
             research_status,research_query,researched_at,created_at,updated_at)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (claim_id, session_id, transcription_id, data.get("segment_index"),
             data.get("exact_quote", ""), data["normalized_claim"], data.get("speaker", ""),
             data.get("status", "Não verificada"), data.get("confidence", ""),
             data.get("rationale", ""), data.get("editorial_notes", ""), source_note_id,
             data.get("research_status", "Pendente"), data.get("research_query", ""),
             data.get("researched_at", ""), timestamp, timestamp),
        )
        row = db.execute("SELECT * FROM claims WHERE id=?", (claim_id,)).fetchone()
    return _claim_row(row)


def update_claim(session_id: str, claim_id: str, data: dict[str, Any]) -> dict[str, Any] | None:
    timestamp = now()
    with connect() as db:
        transcription_id = data.get("transcription_id") or None
        existing_claim = db.execute(
            "SELECT source_note_id FROM claims WHERE id=? AND session_id=?", (claim_id, session_id)
        ).fetchone()
        if existing_claim is None:
            return None
        source_note_id = data.get("source_note_id", existing_claim["source_note_id"]) or None
        if transcription_id and not db.execute(
            "SELECT 1 FROM transcriptions WHERE id=? AND session_id=?", (transcription_id, session_id)
        ).fetchone():
            raise ValueError("A transcrição selecionada não pertence a esta sessão.")
        if source_note_id and not db.execute(
            "SELECT 1 FROM notes WHERE id=? AND session_id=?", (source_note_id, session_id)
        ).fetchone():
            raise ValueError("A anotação selecionada não pertence a esta sessão.")
        cursor = db.execute(
            """UPDATE claims SET transcription_id=?,segment_index=?,exact_quote=?,
            normalized_claim=?,speaker=?,status=?,confidence=?,rationale=?,
            editorial_notes=?,source_note_id=?,research_status='Pendente',
            research_query='',researched_at='',updated_at=? WHERE id=? AND session_id=?""",
            (transcription_id, data.get("segment_index"), data.get("exact_quote", ""),
             data["normalized_claim"], data.get("speaker", ""), data.get("status", "Não verificada"),
             data.get("confidence", ""), data.get("rationale", ""),
             data.get("editorial_notes", ""), source_note_id, timestamp, claim_id, session_id),
        )
        if cursor.rowcount == 0:
            return None
        row = db.execute("SELECT * FROM claims WHERE id=?", (claim_id,)).fetchone()
    return _claim_row(row)


def update_claim_research(
    claim_id: str, research_status: str, research_query: str, researched_at: str,
    rationale: str, status: str, confidence: str,
) -> bool:
    with connect() as db:
        cursor = db.execute(
            """UPDATE claims SET research_status=?,research_query=?,researched_at=?,
            rationale=?,status=?,confidence=?,updated_at=? WHERE id=?""",
            (research_status, research_query, researched_at, rationale, status,
             confidence, now(), claim_id),
        )
    return cursor.rowcount > 0


def delete_claim(session_id: str, claim_id: str) -> bool:
    with connect() as db:
        cursor = db.execute(
            "DELETE FROM claims WHERE id=? AND session_id=?", (claim_id, session_id)
        )
    return cursor.rowcount > 0


def delete_claims_for_transcription(session_id: str, transcription_id: str) -> int:
    """Remove afirmações e evidências geradas a partir de uma transcrição que será reanalisada."""
    with connect() as db:
        rows = db.execute(
            "SELECT id FROM claims WHERE session_id=? AND transcription_id=?",
            (session_id, transcription_id),
        ).fetchall()
        claim_ids = [row["id"] for row in rows]
        if not claim_ids:
            return 0
        placeholders = ",".join("?" for _ in claim_ids)
        db.execute(
            f"DELETE FROM evidence WHERE session_id=? AND claim_id IN ({placeholders})",
            [session_id, *claim_ids],
        )
        db.execute(
            f"DELETE FROM claims WHERE session_id=? AND id IN ({placeholders})",
            [session_id, *claim_ids],
        )
    return len(claim_ids)


def _evidence_row(row: sqlite3.Row) -> dict[str, Any]:
    return dict(row)


def list_evidence(session_id: str) -> list[dict[str, Any]] | None:
    with connect() as db:
        exists = db.execute("SELECT 1 FROM sessions WHERE id=?", (session_id,)).fetchone()
        if not exists:
            return None
        rows = db.execute(
            "SELECT * FROM evidence WHERE session_id=? ORDER BY updated_at DESC",
            (session_id,),
        ).fetchall()
    return [_evidence_row(row) for row in rows]


def create_evidence(session_id: str, data: dict[str, Any]) -> dict[str, Any] | None:
    evidence_id, timestamp = str(uuid4()), now()
    with connect() as db:
        exists = db.execute("SELECT 1 FROM sessions WHERE id=?", (session_id,)).fetchone()
        if not exists:
            return None
        claim_id = data.get("claim_id") or None
        if claim_id and not db.execute(
            "SELECT 1 FROM claims WHERE id=? AND session_id=?", (claim_id, session_id)
        ).fetchone():
            raise ValueError("A afirmação selecionada não pertence a esta sessão.")
        db.execute(
            """INSERT INTO evidence
            (id,session_id,claim_id,title,institution,author,url,publication_date,
             accessed_at,excerpt,page_section,relation,notes,created_at,updated_at)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (evidence_id, session_id, claim_id, data["title"], data.get("institution", ""),
             data.get("author", ""), data.get("url", ""), data.get("publication_date", ""),
             data.get("accessed_at", ""), data.get("excerpt", ""), data.get("page_section", ""),
             data.get("relation", "Contexto"), data.get("notes", ""), timestamp, timestamp),
        )
        if claim_id:
            db.execute(
                "UPDATE claims SET research_status='Pendente',researched_at='',updated_at=? WHERE id=?",
                (timestamp, claim_id),
            )
        row = db.execute("SELECT * FROM evidence WHERE id=?", (evidence_id,)).fetchone()
    return _evidence_row(row)


def update_evidence(session_id: str, evidence_id: str, data: dict[str, Any]) -> dict[str, Any] | None:
    timestamp = now()
    with connect() as db:
        claim_id = data.get("claim_id") or None
        if claim_id and not db.execute(
            "SELECT 1 FROM claims WHERE id=? AND session_id=?", (claim_id, session_id)
        ).fetchone():
            raise ValueError("A afirmação selecionada não pertence a esta sessão.")
        cursor = db.execute(
            """UPDATE evidence SET claim_id=?,title=?,institution=?,author=?,url=?,
            publication_date=?,accessed_at=?,excerpt=?,page_section=?,relation=?,notes=?,
            updated_at=? WHERE id=? AND session_id=?""",
            (claim_id, data["title"], data.get("institution", ""), data.get("author", ""),
             data.get("url", ""), data.get("publication_date", ""), data.get("accessed_at", ""),
             data.get("excerpt", ""), data.get("page_section", ""), data.get("relation", "Contexto"),
             data.get("notes", ""), timestamp, evidence_id, session_id),
        )
        if cursor.rowcount == 0:
            return None
        if claim_id:
            db.execute(
                "UPDATE claims SET research_status='Pendente',researched_at='',updated_at=? WHERE id=?",
                (timestamp, claim_id),
            )
        row = db.execute("SELECT * FROM evidence WHERE id=?", (evidence_id,)).fetchone()
    return _evidence_row(row)


def delete_evidence(session_id: str, evidence_id: str) -> bool:
    with connect() as db:
        row = db.execute(
            "SELECT claim_id FROM evidence WHERE id=? AND session_id=?", (evidence_id, session_id)
        ).fetchone()
        if row is None:
            return False
        cursor = db.execute(
            "DELETE FROM evidence WHERE id=? AND session_id=?", (evidence_id, session_id)
        )
        if row["claim_id"]:
            db.execute(
                "UPDATE claims SET research_status='Pendente',researched_at='',updated_at=? WHERE id=?",
                (now(), row["claim_id"]),
            )
    return cursor.rowcount > 0


def list_speakers(session_id: str) -> list[dict[str, Any]] | None:
    with connect() as db:
        exists = db.execute("SELECT 1 FROM sessions WHERE id=?", (session_id,)).fetchone()
        if not exists:
            return None
        rows = db.execute(
            "SELECT * FROM speakers WHERE session_id=? ORDER BY name COLLATE NOCASE",
            (session_id,),
        ).fetchall()
    return [dict(row) for row in rows]


def create_speaker(session_id: str, name: str, role: str = "") -> dict[str, Any] | None:
    speaker_id, timestamp = str(uuid4()), now()
    with connect() as db:
        exists = db.execute("SELECT 1 FROM sessions WHERE id=?", (session_id,)).fetchone()
        if not exists:
            return None
        try:
            db.execute(
                "INSERT INTO speakers(id,session_id,name,role,created_at,updated_at) VALUES(?,?,?,?,?,?)",
                (speaker_id, session_id, name.strip(), role.strip(), timestamp, timestamp),
            )
        except sqlite3.IntegrityError as exc:
            raise ValueError("Já existe um falante com esse nome nesta sessão.") from exc
        row = db.execute("SELECT * FROM speakers WHERE id=?", (speaker_id,)).fetchone()
    return dict(row)


def delete_speaker(session_id: str, speaker_id: str) -> bool:
    with connect() as db:
        speaker = db.execute(
            "SELECT name FROM speakers WHERE id=? AND session_id=?",
            (speaker_id, session_id),
        ).fetchone()
        if speaker is None:
            return False
        rows = db.execute(
            "SELECT id,segments_json FROM transcriptions WHERE session_id=?",
            (session_id,),
        ).fetchall()
        for row in rows:
            segments = json.loads(row["segments_json"] or "[]")
            changed = False
            for index, segment in enumerate(segments):
                if segment.get("speaker_id") == speaker_id:
                    db.execute(
                        "UPDATE claims SET speaker='',updated_at=? WHERE transcription_id=? AND segment_index=?",
                        (now(), row["id"], index),
                    )
                    segment.pop("speaker_id", None)
                    segment.pop("speaker_name", None)
                    changed = True
            if changed:
                db.execute(
                    "UPDATE transcriptions SET segments_json=? WHERE id=?",
                    (json.dumps(segments, ensure_ascii=False), row["id"]),
                )
        db.execute("DELETE FROM speakers WHERE id=? AND session_id=?", (speaker_id, session_id))
        _invalidate_consolidated_text(db, session_id)
    return True


def assign_transcription_speakers(
    session_id: str, transcription_id: str, assignments: dict[int, str]
) -> dict[str, Any] | None:
    with connect() as db:
        row = db.execute(
            "SELECT segments_json FROM transcriptions WHERE id=? AND session_id=?",
            (transcription_id, session_id),
        ).fetchone()
        if row is None:
            return None
        speakers = {
            item["id"]: item["name"]
            for item in db.execute(
                "SELECT id,name FROM speakers WHERE session_id=?", (session_id,)
            ).fetchall()
        }
        for index, speaker_id in assignments.items():
            if index < 0:
                raise ValueError("Índice de segmento inválido.")
            if speaker_id and speaker_id not in speakers:
                raise ValueError("O falante selecionado não pertence a esta sessão.")
        segments = json.loads(row["segments_json"] or "[]")
        if any(index >= len(segments) for index in assignments):
            raise ValueError("Um dos segmentos informados não existe nesta transcrição.")
        for index, speaker_id in assignments.items():
            if speaker_id:
                segments[index]["speaker_id"] = speaker_id
                segments[index]["speaker_name"] = speakers[speaker_id]
            else:
                segments[index].pop("speaker_id", None)
                segments[index].pop("speaker_name", None)
        db.execute(
            "UPDATE transcriptions SET segments_json=? WHERE id=? AND session_id=?",
            (json.dumps(segments, ensure_ascii=False), transcription_id, session_id),
        )
        for index, speaker_id in assignments.items():
            db.execute(
                "UPDATE claims SET speaker=?,updated_at=? WHERE transcription_id=? AND segment_index=?",
                (speakers.get(speaker_id, ""), now(), transcription_id, index),
            )
        _invalidate_consolidated_text(db, session_id)
    return {"saved": True, "segments": segments}
