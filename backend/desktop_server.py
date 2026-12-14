"""Entry point for the packaged SISTA Press macOS application."""
from __future__ import annotations

import os
from pathlib import Path

data_dir = Path(os.environ.get("SISTA_DATA_DIR", Path.home() / "Library" / "Application Support" / "SISTA Press"))
data_dir.mkdir(parents=True, exist_ok=True)
os.environ.setdefault("DATABASE_URL", f"sqlite:///{(data_dir / 'sista_press.db').as_posix()}")
os.environ.setdefault("SISTA_ENV_FILE", str(data_dir / ".env"))

import uvicorn
from app.main import app

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8765, log_level="info", access_log=False)
