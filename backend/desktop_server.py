"""Entry point for the packaged SISTA Press macOS application."""
from __future__ import annotations

import os
import shutil
import sqlite3
from pathlib import Path

data_dir = Path(os.environ.get("SISTA_DATA_DIR", Path.home() / "Library" / "Application Support" / "SISTA Press"))
data_dir.mkdir(parents=True, exist_ok=True)
database_file = data_dir / "sista_press.db"


def migrate_legacy_storage() -> None:
    """Copy the previous local database and audio into the app's permanent data folder."""
    legacy_storage = Path(os.environ.get("SISTA_LEGACY_STORAGE_DIR", Path.home() / "SISTA-Press" / "storage"))
    legacy_database = legacy_storage / "sista_press.db"
    if database_file.exists() or not legacy_database.exists():
        return

    old_audio = legacy_storage / "audio"
    new_audio = data_dir / "audio"
    if old_audio.is_dir():
        shutil.copytree(old_audio, new_audio, dirs_exist_ok=True)

    # SQLite's online backup API includes committed WAL data. Update the paths stored
    # in audio_files so the migrated records point to the copied files, not the old folder.
    with sqlite3.connect(legacy_database) as source:
        with sqlite3.connect(database_file) as destination:
            source.backup(destination)
            tables = {
                row[0] for row in destination.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                ).fetchall()
            }
            if "audio_files" in tables and old_audio.exists():
                old_root = old_audio.resolve()
                new_root = new_audio.resolve()
                rows = destination.execute(
                    "SELECT id, storage_path FROM audio_files"
                ).fetchall()
                for audio_id, stored_path in rows:
                    try:
                        relative = Path(stored_path).resolve().relative_to(old_root)
                    except (OSError, ValueError):
                        continue
                    destination.execute(
                        "UPDATE audio_files SET storage_path=? WHERE id=?",
                        (str(new_root / relative), audio_id),
                    )
                destination.commit()


migrate_legacy_storage()
os.environ.setdefault("DATABASE_URL", f"sqlite:///{database_file.as_posix()}")
os.environ.setdefault("SISTA_ENV_FILE", str(data_dir / ".env"))

import uvicorn
from app.main import app

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8765, log_level="info", access_log=False)
