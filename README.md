# SISTA Press

Sistema pessoal de apoio à cobertura jornalística do SISTA IV.

Aplicação web local para organizar sessões, gravações, transcrições, evidências e relatórios. O banco SQLite e os arquivos de trabalho ficam no computador; a transcrição via Groq exige internet e envia o áudio selecionado ao serviço externo.

## Estado atual — versão 0.16.0

**Implementado:**
- Interface React + TypeScript.
- API local com FastAPI.
- Verificação da conexão com a Groq sem expor a chave.
- Importação e gravação de áudio pelo navegador (a gravação é baixada localmente).
- Transcrição de arquivos pela Groq, com segmentos e timestamps quando fornecidos pelo serviço.
- Entrada manual de transcrições quando não houver áudio, sem exigir chamada à Groq para salvar.
- Identificação explícita de falantes por rótulos textuais informados pela equipe; a IA respeita esses rótulos e não inventa identidades.
- Criação e seleção de sessões.
- Persistência de sessões, relatórios, transcrições e anotações no SQLite.
- Formulário de informações do relatório com identificação, horários, contexto, participantes, acontecimentos, perguntas, respostas, decisões, cronologia, observações e situação editorial. O salvamento é automático.
- Análise editorial individual das anotações, preservando o texto original.
- Análise estruturada de transcrições pela Groq, com resumo, temas, argumentos, perguntas e respostas, perguntas de acompanhamento para a comitiva, alegações verificáveis e possíveis contradições.
- Persistência das análises das transcrições separadamente do texto literal e recuperação após reiniciar o backend.
- Aba Texto consolidado: gera um rascunho editorial com base nas informações do relatório, transcrições e anotações; o resultado fica salvo no SQLite e pode ser copiado.
- Ação para apagar todas as análises de IA de uma sessão, preservando transcrições e anotações originais.

**Ainda não implementado:**
- Transcrição ao vivo durante a gravação (o fluxo atual começa após o envio do arquivo).
- Exportação editorial final em PDF.

A checagem factual e a Biblioteca de Evidências já estão implementadas. As classificações continuam preliminares e exigem revisão humana.

## Princípios editoriais e técnicos

- Preservar a transcrição literal e o áudio original.
- Manter a análise da IA separada da fala original e das anotações recebidas.
- Vincular análises a trechos e timestamps.
- Exibir fontes, evidências favoráveis e contrárias e limitações.
- Nunca classificar ausência de evidência como falsidade.
- Permitir revisão humana e histórico de alterações.
- Guardar credenciais no backend, nunca no navegador.
- Gravar somente com autorização e transparência adequadas.

## Arquitetura

- **Frontend:** React + TypeScript + Vite.
- **Backend:** Python + FastAPI.
- **Banco local:** SQLite em `storage/sista_press.db` na raiz do repositório.
- **IA:** Groq API com uma única `GROQ_API_KEY`; transcrição e análise usam modelos configuráveis separadamente. A análise de transcrições e a avaliação de evidências usam `GROQ_ANALYSIS_MODEL`, padrão `openai/gpt-oss-20b`.
- **Transcrição atual:** envio de arquivo à API Groq; não é streaming de áudio ao vivo.

## Desenvolvimento local

Requisitos: macOS ou Linux, Node.js LTS, npm e Python 3.11 ou superior.

### 1. Configurar o ambiente

Na raiz do repositório:

```bash
cp .env.example .env
```

Edite o arquivo `.env` e preencha `GROQ_API_KEY`. Não compartilhe esse arquivo.

### 2. Iniciar o backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

A API ficará em `http://127.0.0.1:8000`.

### 3. Iniciar o frontend

Em outro terminal, na raiz do repositório:

```bash
cd frontend
npm install
npm run dev
```

Abra o endereço local exibido pelo Vite, normalmente `http://127.0.0.1:5173`.

### 4. Testes do banco local

Com o ambiente virtual ativado e dentro de `backend`:

```bash
python -m unittest discover -s tests
```

## Dados e cópias de segurança

O banco é criado automaticamente em `storage/sista_press.db`. Essa pasta é ignorada pelo Git e não é enviada ao GitHub. Para fazer backup, feche o backend e copie o arquivo do banco para um local seguro. Não apague o banco se quiser preservar sessões e transcrições.

## Segurança e privacidade

A chave Groq deve permanecer no arquivo `.env` local, ignorado pelo Git. O envio de áudio à Groq é uma transmissão para serviço externo e deve ser informado aos participantes e autorizado pela organização. A aplicação ainda não oferece gravação contínua nem modo offline de transcrição.

## Documentação

- [Especificação do produto](docs/PRODUCT_SPEC.md)
- [Arquitetura técnica](docs/ARCHITECTURE.md)
- [Plano de testes](docs/TEST_PLAN.md)


### Texto consolidado e limpeza de análises — versão 0.6.0
A aba **Texto consolidado** gera um rascunho editorial com informações do relatório, transcrições e anotações. O texto é salvo no banco local, exibido em modo de leitura e pode ser copiado. Para incorporar registros novos, o usuário solicita uma atualização. O texto deve ser revisado antes de qualquer publicação.

Na aba **Análise da IA**, a ação **Apagar análises** remove as análises das transcrições e das anotações da sessão, mas preserva os textos originais, áudios baixados pelo usuário e informações do relatório. Essa ação não apaga sessões nem transcrições.

A transcrição continua sendo por arquivo: a gravação é encerrada, o arquivo é enviado e só então o serviço retorna o texto. A versão 0.6.0 não oferece transcrição em tempo real.

### Edição e exclusão de anotações — versão 0.6.0

Cada anotação pode ser editada ou excluída na própria aba Anotações e observações. Ao editar, a análise anterior é removida e pode ser refeita; ao editar ou excluir, o texto consolidado salvo é invalidado para evitar que continue exibindo uma versão desatualizada. Transcrições e demais anotações permanecem preservadas.


## Versão 0.12.0

- A investigação automática consulta mecanismos alternativos de busca quando o mecanismo principal falha.
- Falhas de pesquisa ou de avaliação permanecem como **Não verificada** e podem ser tentadas novamente.
- A análise de afirmações é executada em paralelo com limite de três tarefas simultâneas.
- O relatório geral integra as afirmações, seus estados editoriais e as fontes vinculadas de todas as seções.
- Os estados de verificação aparecem em etiquetas com fundo colorido nas afirmações, na biblioteca de evidências e no relatório geral.
- Avisos técnicos de simulação e teste não devem ser extraídos como afirmações jornalísticas.

As classificações são resultados preliminares de apoio editorial. A ausência de resultados não prova falsidade, e toda conclusão deve ser conferida nas fontes originais.

## Versão 0.16.0 — painel de cobertura e organização editorial

- O Painel apresenta indicadores da sessão, etapas do fluxo, dados editoriais e atalhos contextuais.
- A navegação mantém todos os módulos, agrupados por etapa para reduzir a sensação de excesso de abas.
- Perguntas para a comitiva ficam na etapa final, depois das áreas de sessão, análise, apuração e edição.
- A geração de perguntas foi restringida a questões substantivas sobre o tema debatido. Perguntas sobre participantes fictícios, simulações, autoria de áudios e testes do aplicativo são proibidas.

## Versão 0.15.0 — transcrição manual e identificação de falantes

- A aba Transcrição literal aceita texto digitado ou colado mesmo quando não existe arquivo de áudio.
- O registro manual é identificado como tal, salvo no SQLite e integrado aos mesmos fluxos de análise, investigação, perguntas, afirmações e texto consolidado.
- Rótulos explícitos como “Moderador” e “Debatedor a favor 1” podem ser incluídos antes de cada fala. A IA usa somente esses rótulos fornecidos; não tenta identificar pessoas pela voz ou presumir posições.
- Registros sem áudio não recebem timestamps inventados. O texto manual invalida automaticamente o rascunho consolidado anterior.

## Versão 0.14.0 — investigação assíncrona e perguntas editoriais

- A transcrição usa `whisper-large-v3-turbo` por padrão; a análise usa `openai/gpt-oss-20b` por padrão, ambos com a mesma `GROQ_API_KEY`.
- A investigação é iniciada em segundo plano; a interface não espera a pesquisa terminar para liberar o usuário.
- O painel consulta o andamento e atualiza afirmações e evidências enquanto a investigação ocorre.
- A aba Perguntas para a comitiva reúne questões automáticas sobre lacunas, contradições e pontos que exigem esclarecimento.
- Os modelos podem ser alterados separadamente por `GROQ_TRANSCRIPTION_MODEL` e `GROQ_ANALYSIS_MODEL`.
- A geração de consultas passou a ser determinística e deixou de consumir uma chamada adicional de IA por afirmação.
- A pesquisa usa até duas consultas principais e aciona mecanismos alternativos somente quando falta diversidade ou resultado.
- O carregamento das páginas encontradas é paralelo, com limite de cinco conexões simultâneas.
- Páginas consultadas ficam em cache temporário de seis horas durante a execução do backend.
- A investigação pode processar até quatro afirmações em paralelo.
- A chamada de transcrição não bloqueia mais o event loop do FastAPI.
- O limite de envio do aplicativo foi ampliado para 95 MiB, abaixo do teto documentado de 100 MB da Groq.

A transcrição literal continua preservada. A aceleração não reduz os critérios de classificação: confirmações e contradições ainda exigem fontes independentes e páginas efetivamente consultadas.