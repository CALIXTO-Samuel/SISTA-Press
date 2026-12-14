# SISTA Press para macOS

O aplicativo empacota a interface React e a API FastAPI em uma janela própria. O backend é iniciado e encerrado junto com o aplicativo. O banco SQLite e os arquivos de áudio ficam no armazenamento local do usuário.

## Requisitos para compilar

- macOS em Apple Silicon (M1/M2/M3/M4).
- Node.js e npm.
- Python compatível com a versão instalada do PyInstaller.
- Conexão à internet durante a compilação para baixar dependências.

## Gerar o instalador

Na raiz do repositório:

    chmod +x desktop/build-macos.sh
    ./desktop/build-macos.sh

O arquivo DMG será gerado em desktop/release/.

## Dados e configuração

O aplicativo usa a pasta do macOS em ~/Library/Application Support/SISTA Press/:

- data/sista_press.db: banco SQLite.
- data/audio/: áudios armazenados pelo aplicativo.
- .env: chave e parâmetros da Groq.
- logs/backend.log: registro técnico do backend.

Na primeira abertura, o aplicativo cria o arquivo .env a partir do modelo. Use o menu **SISTA Press → Abrir arquivo de configuração da Groq** e preencha GROQ_API_KEY. A chave não é incluída no repositório nem no instalador.

A aplicação usa apenas 127.0.0.1; não expõe a API na rede local. A conexão com a internet continua necessária para serviços externos como Groq e pesquisa na web.

## Observações

O pacote inicial é destinado ao Mac Apple Silicon e não está assinado/notarizado pela Apple. O macOS pode exigir confirmação adicional na primeira abertura. Antes de distribuir o aplicativo, será necessário configurar assinatura e notarização.
