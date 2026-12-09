# Especificação do produto — SISTA Press

## Objetivo
Ferramenta pessoal para apoiar a cobertura jornalística do SISTA IV, desde a captação de áudio até a organização de informações e preparação de relatórios.

## Estado de implementação
A versão 0.6.0 oferece interface local, API FastAPI, banco SQLite, gerenciamento de sessões, formulário de informações do relatório, transcrição de arquivos via Groq, análise editorial de transcrições e anotações persistida separadamente. Pesquisa externa de fontes, checagem factual e PDF final ainda estão pendentes.

## Navegação
1. Painel
2. Sessões
3. Áudio
4. Transcrição literal
5. Análise da IA
6. Checagem de fatos
7. Fontes
8. Informações do relatório
9. Anotações e observações\n10. Exportações

## Persistência
Cada sessão contém relatório, transcrições e anotações. Na versão atual, sessões, relatórios, transcrições, anotações e análises de anotações são armazenados em SQLite local. O banco padrão fica em `storage/sista_press.db`, ignorado pelo Git.

## Duas camadas de texto
### Transcrição literal
Representa o áudio reconhecido, com timestamps, identificação de falante quando possível, marcação de incerteza e possibilidade de correção manual. Não deve ser reescrita pela IA.

### Análise da IA
Camada separada que resume ou interpreta cada trecho, identifica argumentos, perguntas, respostas, alegações verificáveis e tópicos. Cada item deve apontar para os segmentos de origem. A IA não pode apresentar paráfrase como citação literal.

## Checagem de fatos — cores oficiais
- Verde: confirmada.
- Vermelho: contradita.
- Laranja: divergente.
- Azul: não verificada.
- Cinza: opinião.

A classificação é provisória e acompanhada por justificativa, confiança calibrada, data/hora da consulta e fontes. Ausência de evidência não significa falsidade. Uma alegação complexa deve ser dividida em proposições verificáveis. Opiniões não recebem rótulo de verdade/falsidade.

## Ficha de alegação
- Texto exato e segmento de transcrição de origem.
- Falante, sessão e timestamp.
- Proposição normalizada pela IA (claramente identificada como paráfrase).
- Consultas realizadas e data/hora.
- Fontes com título, instituição/autor, URL, data, trecho relevante, página/seção e relação com a alegação.
- Evidências favoráveis e contrárias.
- Classificação, justificativa, limitações e confiança.
- Estado: aguardando, pesquisando, evidências encontradas, revisão necessária ou revisada.
- Histórico de mudanças e revisão editorial.

## Informações do relatório
Campos estruturados: título, evento, data, local, horários de início e encerramento, comissão/tribunal, tipo de sessão, tema, pauta, contexto histórico e institucional, objetivo, participantes/delegações, principais acontecimentos, perguntas, respostas, decisões, cronologia, observações do jornalista e situação editorial. Não há campo de instituição organizadora nem campo de autor nas anotações. Salvamento automático e edição manual.

## Fluxo de áudio planejado
- Seleção explícita do microfone.
- Teste de nível antes da gravação.
- Gravação contínua do original em arquivo local.
- Segmentação para envio de trechos à API de transcrição.
- Reenvio controlado em caso de falha, sem interromper a gravação original.
- Transcrição progressiva com timestamps e estados provisórios/finais.
- Análise acionada após trechos estabilizarem, com atualização quando a transcrição for corrigida.
- Importação de gravação já existente.

A versão atual permite importar arquivos e gravar pelo microfone no navegador. A gravação é finalizada no navegador, baixada no computador e depois pode ser enviada manualmente à Groq. Após salvar uma transcrição, a aba Análise da IA permite solicitar uma análise estruturada, armazenada no SQLite e recuperada ao reabrir a sessão. Ainda não há envio segmentado nem transcrição progressiva durante a fala; não anunciar suporte a transcrição ao vivo.

## Privacidade e integridade
- Obter autorização da organização e informar participantes conforme as regras aplicáveis.
- Chave Groq somente no backend.
- Informar que o áudio enviado à API sai do computador.
- Preservar áudio original e trilha de auditoria.
- Não inventar falantes, fontes, citações, datas ou fatos.
- Diferenciar dados observados, declarações, inferências e opiniões.
- Toda classificação automática permanece sujeita a revisão humana.


## Anotações e observações
- Cada anotação pertence a uma sessão e registra categoria e texto original.
- Categorias: relato, observação, percepção pessoal, dúvida ou outro.
- O texto original é preservado e exibido sem reescrita.
- A IA gera uma camada separada com resumo, relevância editorial, motivos, possíveis contribuições ao relatório, verificações sugeridas e cuidados editoriais.
- A análise não confirma a veracidade do relato e não realiza pesquisa externa. A ausência de confirmação deve ser tratada como ponto a investigar, nunca como prova de falsidade.
- O voluntário pode registrar uma percepção sem que ela seja apresentada como fato.
- A análise é opcional; o registro funciona mesmo sem a chave Groq.


## Análise de transcrições — versão 0.5.0
A análise é solicitada por transcrição na aba Análise da IA. O resultado contém resumo, temas, argumentos, perguntas e respostas, alegações que merecem investigação, possíveis contradições internas, pontos editoriais e limitações. A análise permanece vinculada à transcrição original e é persistida em tabela própria. Alegações identificadas não são classificadas como verdadeiras ou falsas nessa etapa: a pesquisa de fontes e a checagem factual são módulos posteriores.


## Texto consolidado — versão 0.5.0
A aba Texto consolidado gera um rascunho editorial a partir das informações do relatório, transcrições e anotações da sessão, incluindo análises de IA disponíveis. O texto é persistido no campo consolidado_text do relatório da sessão, apresentado em modo de leitura e pode ser copiado. O usuário solicita uma nova geração para incorporar registros recentes. A geração não faz pesquisa externa nem confirma alegações.

## Edição e exclusão de anotações — versão 0.6.0

Cada anotação pode ser editada ou excluída individualmente. Ao editar, o texto original é atualizado, a análise de IA anterior é removida e o status volta para pendente, permitindo uma nova análise. Ao editar ou excluir uma anotação, o texto consolidado salvo é invalidado para evitar conteúdo desatualizado; o usuário pode gerar uma nova versão. As demais anotações, transcrições e análises de transcrições são preservadas.

## Limpeza de análises
A ação Apagar análises remove as análises de IA das transcrições e anotações e também o rascunho consolidado. Os textos originais das transcrições, das anotações e as informações do relatório são preservados. A ação é limitada à sessão selecionada.

## Limitação de áudio
A gravação pelo navegador ainda é finalizada e salva como arquivo local. A transcrição só começa após o envio manual do arquivo à Groq. Não há transcrição ao vivo ou streaming de segmentos nesta versão.
