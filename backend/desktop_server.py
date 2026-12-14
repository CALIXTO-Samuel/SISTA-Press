"""Entry point for the packaged SISTA Press macOS application."""
from __future__ import annotations

import os
import shutil
import sqlite3
from pathlib import Path

data_dir = Path(os.environ.get("SISTA_DATA_DIR", Path.home() / "Library" / "Application Support" / "SISTA Press"))
data_dir.mkdir(parents=True, exist_ok=True)
database_file = data_dir / "sista_press.db"

# Use SQLite's online backup API so a running local server's WAL is included safely.
legacy_storage = Path(os.environ.get("SISTA_LEGACY_STORAGE_DIR", Path.home() / "SISTA-Press" / "storage"))
legacy_database = legacy_storage / "sista_press.db"
if not database_file.exists() and legacy_database.exists():
    old_audio = legacy_storage / "audio"
    new_audio = data_dir / "audio"
    if old_audio.is_dir() and not new_audio.exists():
        shutil.copytree(old_audio, new_audio)
    with sqlite3.connect(legacy_database) as source:
        with sqlite3.connect(database_file) as destination:
            source.backup(destination)

os.environ.setdefault("DATABASE_URL", f"sqlite:///{database_file.as_posix()}")
os.environ.setdefault("SISTA_ENV_FILE", str(data_dir / ".env"))

import uvicorn
from app.main import app

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8765, log_level="info", access_log=False)
