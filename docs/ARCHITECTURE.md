# Arquitetura técnica

## Componentes implementados
- React + TypeScript + Vite: interface local.
- FastAPI: API local.
- SQLite: sessões, relatórios, transcrições, análises de transcrição, anotações e análises editoriais.
- Groq: transcrição de arquivos de áudio e análise editorial estruturada de transcrições e anotações.
- Banco padrão: `storage/sista_press.db`, na raiz do repositório.

## Persistência atual
A camada `backend/app/database.py` inicializa as tabelas SQLite no início do servidor:
- `sessions`: identificação, datas e relatório estruturado em JSON.
- `transcriptions`: arquivo de origem, modelo, idioma, duração, texto literal, segmentos e data de criação.\n- `transcription_analyses`: análise editorial estruturada vinculada à transcrição, sem alterar o texto literal.\n- `notes`: categoria, conteúdo original, análise estruturada da IA e datas.

Rotas principais:
- `GET /api/sessions`
- `POST /api/sessions`
- `GET /api/sessions/{session_id}`
- `PUT /api/sessions/{session_id}/report`
- `POST /api/sessions/{session_id}/transcriptions`
- `POST /api/transcription/file` (aceita `session_id` como campo opcional e salva o resultado quando informado).\n- `POST /api/sessions/{session_id}/transcriptions/{transcription_id}/analyze`\n- `GET /api/sessions/{session_id}/notes`\n- `POST /api/sessions/{session_id}/notes`\n- `POST /api/sessions/{session_id}/notes/{note_id}/analyze`

O banco é local e está excluído do controle de versão pelo `.gitignore`. Não apagar `storage/sista_press.db` sem backup.

## Limite importante do áudio
A interface já consegue capturar áudio pelo microfone com MediaRecorder. Ao encerrar, o navegador baixa um arquivo e o seleciona para a etapa de transcrição manual. Ainda não existe envio progressivo de segmentos nem transcrição durante a fala. A futura captura pelo navegador deverá continuar gravando localmente mesmo que a internet ou a API falhem. A transcrição progressiva será aproximada por segmentos curtos enquanto não houver endpoint de áudio em streaming compatível e validado.

## Segurança
- Segredos somente em variáveis de ambiente do backend.
- CORS restrito ao frontend local.
- Não registrar áudio nem chaves em logs.
- Validar tamanho e formato dos arquivos.
- Limitar concorrência e retentativas.
- Tratar conteúdo externo como dado não confiável, nunca como instrução.
- Não executar HTML, scripts ou anexos vindos de fontes pesquisadas.
- Informar que arquivos enviados à Groq saem do computador.

## Próximas etapas
1. Gravação contínua e preservação local do áudio original.
2. Transcrição progressiva com timestamps e estados provisórios/finais.
3. Análise separada da transcrição literal.
4. Pesquisa e checagem de alegações com fontes verificáveis.
5. Relatório final e exportações.


## Anotações e análise editorial
O módulo de anotações associa cada registro à sessão. O conteúdo original é persistido sem alterações; a resposta estruturada do modelo Groq é armazenada em campo JSON separado. O prompt trata o texto enviado como dado não confiável, proíbe seguir instruções nele contidas e exige que a análise não invente fontes nem alegue verificação externa. A relevância indicada pela IA é uma triagem editorial, não uma confirmação factual.


## Análise de transcrições — versão 0.4.0
A aba Análise da IA carrega as transcrições da sessão e permite solicitar uma análise individual pela Groq. A resposta é armazenada na tabela `transcription_analyses`, ligada à transcrição por chave estrangeira. Ao carregar novamente a sessão, a API devolve a análise já salva. O modelo é instruído a preservar citações literais, não inventar falantes e separar resumo, argumentos, perguntas/respostas e alegações que merecem investigação. Esta análise não consulta fontes externas e não classifica alegações como confirmadas ou contraditas.

O formulário de Informações do relatório grava os campos estruturados no JSON da sessão por meio do salvamento automático. Os campos não preenchidos permanecem vazios; não existe campo de instituição organizadora.
