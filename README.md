# SISTA Press

Sistema pessoal de apoio à cobertura jornalística do SISTA IV.

O SISTA Press foi planejado para funcionar como uma aplicação web local no macOS, com interface no navegador, servidor local, armazenamento local e integração opcional com a API Groq para transcrição e análise de linguagem.

## Estado do projeto

**Fase inicial — fundação e protótipo.** Esta primeira versão estabelece a arquitetura, a documentação e a interface-base. A captura contínua, a transcrição progressiva, a pesquisa de fontes e a checagem automatizada serão implementadas e testadas em etapas. Não são funcionalidades concluídas nesta fase.

## Princípios

- Preservar o áudio original e a transcrição literal.
- Manter a análise da IA separada da fala original.
- Vincular cada análise ao trecho, participante e timestamp correspondentes.
- Exibir fontes, links, trechos de evidência e limitações.
- Nunca classificar ausência de evidência como falsidade.
- Permitir revisão humana e histórico de alterações.
- Guardar credenciais no backend, nunca no navegador.
- Informar quando recursos dependem de internet ou de serviços externos.
- Gravar somente com autorização e transparência adequadas.

## Arquitetura planejada

- **Frontend:** React + TypeScript + Vite.
- **Backend:** Python + FastAPI.
- **Banco local:** SQLite.
- **IA:** Groq API, configurável por variáveis de ambiente.
- **Áudio:** captura no navegador e importação de arquivos.
- **Transcrição:** segmentos de áudio enviados à API de transcrição Groq.
- **Checagem:** pipeline de alegações, pesquisa de fontes, evidências e classificação provisória.

## Desenvolvimento local

### Requisitos

- macOS ou Linux
- Node.js LTS e npm
- Python 3.11 ou superior
- Chave de API Groq para testar recursos de IA

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env
uvicorn app.main:app --reload
```

### Frontend

Em outro terminal:

```bash
cd frontend
npm install
npm run dev
```

O frontend estará disponível no endereço informado pelo Vite; a API local ficará em `http://127.0.0.1:8000`.

## Segurança e privacidade

Não coloque a chave Groq em arquivos do frontend, commits, issues ou capturas de tela. O arquivo `.env` é local e ignorado pelo Git. O envio de áudio à Groq é uma transmissão para serviço externo e deve ser claramente informado; o modo local/offline não deve ser anunciado como disponível até ser implementado e validado.

## Documentação

- [Especificação do produto](docs/PRODUCT_SPEC.md)
- [Arquitetura técnica](docs/ARCHITECTURE.md)
- [Plano de testes](docs/TEST_PLAN.md)
