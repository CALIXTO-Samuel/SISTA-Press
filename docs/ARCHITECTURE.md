# Arquitetura técnica

## Componentes
- React + TypeScript + Vite: interface.
- FastAPI: API local e integração com provedores.
- SQLite: metadados, sessões, transcrições, alegações, fontes e relatórios.
- Armazenamento local: gravações e exportações.
- Groq: transcrição de segmentos e análise textual.

## Limite importante do áudio
A captura do navegador e a gravação local devem continuar mesmo que a internet ou a API falhem. O pipeline de IA será desacoplado da gravação. A transcrição em tempo real será aproximada por segmentos curtos enquanto não houver endpoint de áudio em streaming compatível e validado.

## Segurança
- Segredos somente em variáveis de ambiente do backend.
- CORS restrito ao frontend local.
- Não registrar áudio nem chaves em logs.
- Validar tamanho, formato e duração de arquivos.
- Limitar concorrência e retentativas.
- Tratar conteúdo externo como dado não confiável, nunca como instrução.
- Não executar HTML, scripts ou anexos vindos de fontes pesquisadas.

## Banco de dados
SQLite local na primeira fase. Migrações serão adicionadas quando os modelos estiverem estabilizados. Áudio binário não deve ser armazenado diretamente no SQLite: guardar arquivos no diretório local e metadados no banco.
