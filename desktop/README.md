# SISTA Press para macOS

O SISTA Press é empacotado como um aplicativo portátil para macOS Apple Silicon. A interface e o backend FastAPI ficam dentro do próprio pacote; o backend inicia e encerra junto com o aplicativo. Não é necessário instalar Python, Node.js, dependências ou configurar um servidor para usar o programa.

O banco SQLite e os arquivos de áudio ficam no armazenamento local do usuário. Na primeira abertura, se encontrar `storage/sista_press.db` na pasta antiga `~/SISTA-Press`, o aplicativo faz uma cópia consistente pelo mecanismo de backup do SQLite e copia a pasta de áudios; os arquivos antigos não são apagados.

## Como usar o pacote

O pacote oficial é gerado pelo GitHub Actions em um Mac Apple Silicon. Para obtê-lo, abra a execução mais recente em [Ações do SISTA Press](https://github.com/CALIXTO-Samuel/SISTA-Press/actions/workflows/desktop-branch-checks.yml?query=branch%3Adesktop%2Fmacos-app) e baixe o artefato **SISTA-Press-macOS-arm64** ao final da execução. Não é necessário instalar Node.js, Python, Electron ou dependências no Mac para executar o programa.

1. Baixe e extraia o arquivo ZIP.
2. Abra `SISTA Press.app` com dois cliques.
3. Na primeira abertura, o macOS pode solicitar confirmação porque o pacote ainda não está assinado/notarizado.
4. Para remover o aplicativo, feche-o e apague o arquivo `.app`. Os dados ficam separados e não são apagados automaticamente.

Não há instalador e não é necessário mover o aplicativo para a pasta Aplicativos.

## Requisitos para gerar o pacote (somente desenvolvimento)

- macOS em Apple Silicon (M1/M2/M3/M4).
- Node.js e npm.
- Python compatível com a versão instalada do PyInstaller.
- Conexão à internet durante a compilação para baixar dependências.

Na raiz do repositório:

    chmod +x desktop/build-macos.sh
    ./desktop/build-macos.sh

O ZIP portátil será gerado em `desktop/release/`.

## Dados e configuração

O aplicativo usa a pasta do macOS em `~/Library/Application Support/SISTA Press/`:

- `data/sista_press.db`: banco SQLite.
- `data/audio/`: áudios armazenados pelo aplicativo.
- `.env`: chave e parâmetros da Groq.
- `logs/backend.log`: registro técnico do backend.

Na primeira abertura, o aplicativo reaproveita o arquivo `.env` de `~/SISTA-Press` quando ele existe; caso contrário, cria um modelo. Use o menu **SISTA Press → Abrir arquivo de configuração da Groq** para preencher `GROQ_API_KEY`. A chave não é incluída no repositório nem no pacote.

A aplicação usa apenas `127.0.0.1` e não expõe a API na rede local. A conexão com a internet continua necessária para serviços externos como Groq e pesquisa automática na web. Sem internet, os dados locais continuam disponíveis, mas esses serviços externos não funcionam.

## Observações

O pacote é destinado a Macs Apple Silicon. Ele ainda não está assinado/notarizado pela Apple, então o macOS pode exigir confirmação adicional na primeira abertura.
