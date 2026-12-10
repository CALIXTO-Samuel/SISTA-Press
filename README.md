# SISTA Press

Sistema pessoal de apoio à cobertura jornalística do SISTA IV.

Aplicação web local para organizar sessões, gravações, transcrições, afirmações, evidências e relatórios. O banco SQLite e os arquivos de trabalho ficam no computador. A transcrição e a análise via Groq exigem internet e enviam os dados selecionados ao serviço externo.

## Estado atual — versão 0.16.0

**Implementado:**
- Interface React + TypeScript + Vite e API local com FastAPI.
- Verificação da conexão com a Groq sem expor a chave.
- Criação, seleção e persistência de sessões no SQLite.
- Gravação pelo navegador e importação de arquivos de áudio.
- Armazenamento gerenciado de áudios e exclusão vinculada dos registros derivados.
- Transcrição de arquivos pela Groq, com segmentos e timestamps quando fornecidos pelo serviço.
- Entrada manual de transcrições quando não houver áudio, sem exigir chamada à Groq para salvar.
- Uso de rótulos explícitos de falantes fornecidos pela equipe; a IA respeita esses rótulos e não inventa identidades.
- Persistência separada de transcrições literais e análises da IA.
- Análise estruturada de transcrições: resumo, temas, argumentos, perguntas e respostas, afirmações verificáveis e possíveis contradições.
- Extração automática de afirmações e argumentos, com vínculo à transcrição e à origem do material.
- Investigação automática de afirmações, pesquisa de fontes, recuperação de páginas e armazenamento de evidências.
- Biblioteca de evidências e classificações editoriais: Confirmada, Contradita, Divergente, Não verificada e Opinião.
- Reavaliação de afirmações quando evidências são adicionadas, removidas ou atualizadas.
- Anotações editáveis, com texto original preservado e análise de IA separada.
- Formulário de informações do relatório com identificação, horários, contexto, participantes, acontecimentos, perguntas, respostas, decisões, cronologia, observações e situação editorial. O salvamento é automático.
- Texto consolidado por seção e relatório geral que reúne informações das seções.
- Perguntas automáticas para a comitiva, direcionadas a lacunas, contradições e pontos substantivos do debate.
- Painel com indicadores da sessão, etapas do fluxo e atalhos contextuais.
- Navegação agrupada por etapas, mantendo todos os módulos.
- Testes automatizados de backend e verificações de tipo e build do frontend no GitHub Actions.

**Ainda não implementado ou não concluído:**
- Transcrição ao vivo durante a gravação. O fluxo atual começa após o envio do arquivo.
- Diarização automática confiável de falantes em áudios com várias vozes. Rótulos manuais podem ser informados, mas a identificação automática ainda não está implementada.
- Compressão e divisão automáticas de arquivos grandes em partes, com reconstrução de timestamps.
- Exportação editorial final em PDF.

As classificações factuais são apoio editorial e exigem revisão humana. Ausência de evidência não significa falsidade. A aplicação não deve apresentar uma alegação como confirmada ou contradita sem fontes suficientes e verificáveis.

## Histórico de versões

Este histórico registra as alterações funcionais e técnicas incorporadas em cada versão publicada no desenvolvimento. Correções internas e ajustes de testes também fazem parte do histórico da versão correspondente, mesmo quando não aparecem como uma função nova na interface.

### 0.1.0 — protótipo inicial
- Estrutura inicial do projeto e da aplicação web.
- Primeira organização da interface, do backend local e da comunicação entre os componentes.
- Início do fluxo de sessões e da integração com a Groq para processamento de áudio.

### 0.2.0 — estrutura de sessões e registros
- Gerenciamento de sessões e salvamento das informações do relatório.
- Persistência local de sessões, relatórios e transcrições em SQLite.
- Definição da separação entre transcrição literal e análise editorial.
- Documentação do fluxo de áudio por arquivo e das limitações da transcrição.
- Especificação dos campos do relatório e dos princípios de integridade e privacidade.

### 0.3.0 — anotações e controle de qualidade
- Criação do módulo de anotações e observações.
- Armazenamento do texto original das anotações, sem reescrita pela IA.
- Análise editorial estruturada das anotações pela Groq, em camada separada.
- Categorias para relatos, observações, percepções, dúvidas e outros registros.
- Validação dos dados de entrada e persistência das anotações.
- Inclusão de verificações automatizadas de qualidade para backend e frontend.
- Remoção do campo de autoria das anotações.

### 0.4.0 — análise de transcrições
- Análise estruturada de transcrições pela Groq.
- Separação entre transcrição literal e análise de IA persistida.
- Extração de resumo, temas, argumentos, perguntas, respostas, alegações que merecem investigação e possíveis contradições internas.
- Vínculo da análise à transcrição de origem e recuperação após reabrir a sessão.
- Criação do formulário de informações do relatório com salvamento automático.
- Ajustes de documentação, API e testes para a análise persistente.

### 0.5.0 — texto consolidado
- Criação da aba Texto consolidado.
- Geração de rascunho editorial a partir das informações do relatório, transcrições e anotações.
- Salvamento do texto consolidado no banco local e opção de copiar o conteúdo.
- Ação para apagar análises de IA de uma sessão sem apagar os textos originais.
- Invalidação do rascunho consolidado quando as análises são apagadas, evitando manter um texto desatualizado.
- Revisão da apresentação visual do texto editorial e dos avisos de integridade.

### 0.6.0 — edição de anotações e preparação do gerenciamento de áudio
- Edição e exclusão individual de anotações.
- Remoção da análise anterior quando uma anotação é alterada, permitindo nova análise.
- Invalidação do texto consolidado após alterações em anotações.
- Ajustes de validação, persistência e testes do ciclo de edição e exclusão.
- Preparação do gerenciamento de arquivos de áudio associados às transcrições.

### 0.7.0 — biblioteca e exclusão de áudios
- Armazenamento gerenciado de cópias dos áudios associados às transcrições.
- Biblioteca de áudios salvos na sessão.
- Endpoint de exclusão de registros de áudio.
- Exclusão em cascata dos dados derivados do áudio removido, incluindo transcrição e informações relacionadas.
- Compatibilidade com registros antigos que não possuíam cópia gerenciada.
- Correção da exibição de segmentos vazios e de timestamps indisponíveis.
- Testes de persistência e exclusão dos áudios.

### 0.8.0 — afirmações, evidências e investigação automática
- Criação da estrutura de dados e das rotas de API para afirmações e evidências.
- Persistência das afirmações extraídas e dos registros de evidência.
- Início do fluxo de pesquisa automática de afirmações.
- Conexão entre transcrições, anotações, afirmações e evidências.
- Registro da origem das afirmações e do estado da investigação.
- Inclusão de pesquisa externa e recuperação de páginas para apoiar a checagem.
- Renderização de Markdown e organização visual das áreas de afirmações e evidências.

### 0.9.0 — extração automática e revisão da investigação
- Integração da extração de argumentos e afirmações ao fluxo de análise dos áudios.
- Separação de argumentos e proposições factuais para investigação individual.
- Atualização automática da análise após a investigação.
- Remoção de afirmações antigas quando a origem é alterada, evitando dados desatualizados.
- Reavaliação de afirmações quando evidências são adicionadas, removidas ou atualizadas.
- Preservação da origem das afirmações extraídas de anotações.
- Opção de atualizar investigações já concluídas.
- Testes de persistência, reavaliação e limpeza dos dados derivados.

### 0.10.0 — fontes confiáveis e integridade da apuração
- Política de seleção de fontes para priorizar órgãos públicos, organizações internacionais, universidades, publicações acadêmicas, imprensa profissional e entidades de verificação.
- Rejeição de redes sociais, fóruns, blogs pessoais e Wikipedia como fontes de confirmação.
- Recuperação do conteúdo das páginas antes de usar trechos como evidência.
- Distinção entre trechos extraídos de páginas consultadas e simples resultados de busca.
- Exigência de fontes independentes e evidências relacionadas à afirmação para classificações definitivas.
- Critérios específicos para classificação Divergente, com evidências independentes em sentidos diferentes.
- Exclusão de seções e limpeza dos respectivos arquivos e registros derivados.
- Inclusão de testes automatizados para política de fontes e integridade dos registros.

### 0.11.0 — relatório geral de cobertura
- Criação de um relatório geral que reúne informações de todas as seções da cobertura.
- Integração das afirmações investigadas, classificações e fontes ao relatório.
- Separação entre o texto consolidado de uma seção e o relatório geral da cobertura.
- Exclusão de metadados de gravação e de informações técnicas da extração de argumentos e afirmações jornalísticas.

### 0.12.0 — confiabilidade da checagem factual
- Pesquisa alternativa quando o mecanismo principal falha ou retorna poucos resultados.
- Retentativas controladas para falhas de pesquisa e avaliação.
- Execução concorrente das verificações factuais com limite de tarefas simultâneas.
- Inclusão de estados de verificação em etiquetas com fundo colorido nas afirmações, na biblioteca de evidências e no relatório geral.
- Exclusão de informações sobre simulação e testes técnicos da extração de afirmações jornalísticas.
- Integração de registros de investigação ao relatório geral.
- Testes de fallback, retentativas, classificação e relatório integrado.

### 0.13.0 — otimização do processamento Groq
- Otimização do fluxo de processamento de transcrições e análises.
- Redução de chamadas desnecessárias à IA e organização das etapas de extração.
- Ajustes de configuração dos modelos de transcrição e análise.
- Melhorias no tratamento de tarefas, respostas e estados do processamento.
- Atualização dos testes e dos registros de versão relacionados ao pipeline.

### 0.14.0 — investigação assíncrona e perguntas para a comitiva
- Investigação executada em segundo plano, sem bloquear a interface enquanto a pesquisa ocorre.
- Consulta de status e atualização progressiva das informações da investigação.
- Fila para novos materiais enviados enquanto uma investigação está em andamento.
- Criação da aba Perguntas para a comitiva.
- Geração de perguntas objetivas a partir de lacunas, contradições e pontos que exigem esclarecimento.
- Configuração independente dos modelos Groq de transcrição e análise, utilizando a mesma chave de API.
- Otimizações de pesquisa, carregamento de páginas, concorrência e processamento de transcrições.
- Atualização da interface para acompanhar o andamento da investigação.

### 0.15.0 — transcrição manual
- Inclusão de formulário para inserir ou colar uma transcrição quando não houver arquivo de áudio.
- Salvamento da transcrição manual no SQLite sem exigir uma chamada à Groq.
- Identificação visual de transcrições inseridas manualmente.
- Suporte a rótulos explícitos de falantes, como Moderador e Debatedor a favor 1.
- Instruções para a IA preservar os rótulos fornecidos e não inventar identidades ou posições.
- Ausência de timestamps inventados em transcrições manuais.
- Integração do texto manual ao fluxo de análise e investigação.
- Invalidação do texto consolidado quando uma nova transcrição é adicionada.

### 0.16.0 — painel de cobertura e navegação editorial
- Redesenho do Painel com indicadores da sessão, etapas do fluxo e atalhos contextuais.
- Exibição de contagens de áudios, transcrições, análises, afirmações, evidências e perguntas.
- Exibição de informações editoriais da sessão e do estado das integrações.
- Organização da navegação em grupos: Sessão; Análise e apuração; Edição e registros; Etapa final.
- Manutenção de todos os módulos existentes, sem remoção de abas.
- Posicionamento de Perguntas para a comitiva como última etapa do fluxo.
- Restrição das perguntas geradas a temas substantivos do debate, evitando questões sobre participantes fictícios, simulações, origem dos áudios e funcionamento do aplicativo.
- Atualização dos indicadores do Painel ao retornar de outros módulos.

## Princípios editoriais e técnicos

- Preservar a transcrição literal e o áudio original.
- Manter a análise da IA separada da fala original e das anotações recebidas.
- Vincular análises a trechos e timestamps quando disponíveis.
- Exibir fontes, evidências favoráveis e contrárias e limitações.
- Nunca classificar ausência de evidência como falsidade.
- Dividir alegações complexas em proposições verificáveis.
- Tratar opiniões como opiniões, sem classificá-las como verdadeiras ou falsas.
- Permitir revisão humana e histórico de alterações.
- Guardar credenciais no backend, nunca no navegador.
- Gravar somente com autorização e transparência adequadas.
- Tratar conteúdo externo como dado não confiável, nunca como instrução.

## Arquitetura

- **Frontend:** React + TypeScript + Vite.
- **Backend:** Python + FastAPI.
- **Banco local:** SQLite em storage/sista_press.db na raiz do repositório.
- **IA:** Groq API com uma única GROQ_API_KEY; transcrição e análise usam modelos configuráveis separadamente.
- **Modelo de análise padrão:** openai/gpt-oss-20b.
- **Modelo de transcrição padrão:** whisper-large-v3-turbo.
- **Pesquisa:** mecanismo de busca externo e recuperação de páginas para avaliação de afirmações.
- **Transcrição atual:** envio de arquivo à API Groq; não é streaming de áudio ao vivo.

## Desenvolvimento local

Requisitos: macOS ou Linux, Node.js LTS, npm e Python 3.11 ou superior.

### 1. Configurar o ambiente

Na raiz do repositório:

~~~bash
cp .env.example .env
~~~

Edite o arquivo .env e preencha GROQ_API_KEY. Não compartilhe esse arquivo.

### 2. Iniciar o backend

~~~bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
~~~

A API ficará em http://127.0.0.1:8000.

### 3. Iniciar o frontend

Em outro terminal, na raiz do repositório:

~~~bash
cd frontend
npm install
npm run dev
~~~

Abra o endereço local exibido pelo Vite, normalmente http://127.0.0.1:5173.

### 4. Testes do banco local

Com o ambiente virtual ativado e dentro de backend:

~~~bash
python -m unittest discover -s tests
~~~

## Dados e cópias de segurança

O banco é criado automaticamente em storage/sista_press.db. Essa pasta é ignorada pelo Git e não é enviada ao GitHub. Para fazer backup, feche o backend e copie o arquivo do banco para um local seguro. Não apague o banco se quiser preservar sessões e transcrições.

## Segurança e privacidade

A chave Groq deve permanecer no arquivo .env local, ignorado pelo Git. O envio de áudio à Groq é uma transmissão para serviço externo e deve ser informado aos participantes e autorizado pela organização. A aplicação ainda não oferece gravação contínua com transcrição ao vivo nem modo offline de transcrição.

## Documentação

- Especificação do produto: docs/PRODUCT_SPEC.md
- Arquitetura técnica: docs/ARCHITECTURE.md
- Plano de testes: docs/TEST_PLAN.md
