# SISTA Press para macOS

O aplicativo empacota a interface React e a API FastAPI em uma janela própria. O backend é iniciado e encerrado junto com o aplicativo. O banco SQLite e os arquivos de áudio ficam no armazenamento local do usuário. Na primeira abertura, se encontrar storage/sista_press.db na pasta antiga ~/SISTA-Press, o aplicativo faz uma cópia consistente pelo mecanismo de backup do SQLite e copia a pasta de áudios; os arquivos antigos não são apagados.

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

Na primeira abertura, o aplicativo reaproveita o arquivo .env de ~/SISTA-Press quando ele existe; caso contrário, cria um modelo. Use o menu **SISTA Press → Abrir arquivo de configuração da Groq** para conferir ou preencher GROQ_API_KEY. Depois de alterar a chave, feche e abra o aplicativo novamente. A chave não é incluída no repositório nem no instalador.

A aplicação usa apenas 127.0.0.1; não expõe a API na rede local. A conexão com a internet continua necessária para serviços externos como Groq e pesquisa na web.

## Observações

O pacote inicial é destinado ao Mac Apple Silicon e não está assinado/notarizado pela Apple. O macOS pode exigir confirmação adicional na primeira abertura. Antes de distribuir o aplicativo, será necessário configurar assinatura e notarização.
