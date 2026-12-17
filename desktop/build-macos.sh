#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
PYTHON_BIN="${PYTHON_BIN:-python3.12}"

if [[ "$(uname -s)" != "Darwin" || "$(uname -m)" != "arm64" ]]; then
  echo "Este pacote deve ser compilado em um Mac Apple Silicon." >&2
  exit 1
fi
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Node.js e npm são necessários somente para gerar o pacote, não para executar o aplicativo." >&2
  exit 1
fi
if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
  echo "Python 3.12 não foi encontrado. O pacote oficial é compilado automaticamente pelo GitHub Actions." >&2
  exit 1
fi
"$PYTHON_BIN" -c 'import sys; assert sys.version_info[:2] == (3, 12), f"Use Python 3.12; encontrado {sys.version.split()[0]}"'

rm -rf desktop/.venv desktop/dist/backend desktop/build desktop/release
"$PYTHON_BIN" -m venv desktop/.venv
desktop/.venv/bin/python -m pip install --upgrade pip
desktop/.venv/bin/python -m pip install -r backend/requirements.txt pyinstaller
npm --prefix frontend install --no-audit --no-fund
VITE_DESKTOP_BUILD=1 VITE_API_URL="http://127.0.0.1:8765" npm --prefix frontend run build

mkdir -p desktop/dist/backend
desktop/.venv/bin/pyinstaller \
  --noconfirm --clean --onedir \
  --name sista-backend \
  --paths backend \
  --distpath desktop/dist/backend \
  --workpath desktop/build \
  --collect-submodules app \
  --collect-all fastapi \
  --collect-all uvicorn \
  --collect-all groq \
  --collect-all ddgs \
  --collect-all pydantic \
  --collect-all multipart \
  --collect-all dotenv \
  --collect-all bs4 \
  --collect-all requests \
  backend/desktop_server.py

chmod +x desktop/dist/backend/sista-backend/sista-backend
npm --prefix desktop install --no-audit --no-fund
npm --prefix desktop run dist

echo ""
echo "Pacote portátil concluído: desktop/release/SISTA-Press-0.21.4-arm64.zip"
