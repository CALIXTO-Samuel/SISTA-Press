#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
if [[ -z "${PYTHON_BIN:-}" ]]; then
  if command -v python3.12 >/dev/null 2>&1; then PYTHON_BIN="python3.12"; else PYTHON_BIN="python3"; fi
fi

if [[ "$(uname -s)" != "Darwin" || "$(uname -m)" != "arm64" ]]; then
  echo "Este pacote deve ser compilado em um Mac Apple Silicon." >&2
  exit 1
fi
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Node.js e npm precisam estar disponíveis para gerar o pacote." >&2
  exit 1
fi

"$PYTHON_BIN" -m venv desktop/.venv
desktop/.venv/bin/python -m pip install --upgrade pip
desktop/.venv/bin/python -m pip install -r backend/requirements.txt pyinstaller
npm --prefix frontend install --no-audit --no-fund
VITE_DESKTOP_BUILD=1 VITE_API_URL="http://127.0.0.1:8765" npm --prefix frontend run build

rm -rf desktop/dist/backend desktop/build
mkdir -p desktop/dist/backend
desktop/.venv/bin/pyinstaller \
  --noconfirm --clean --onedir \
  --name sista-backend \
  --paths backend \
  --distpath desktop/dist/backend \
  --workpath desktop/build \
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
echo "Pacote portátil concluído. O arquivo .zip com o SISTA Press.app está em desktop/release/."
