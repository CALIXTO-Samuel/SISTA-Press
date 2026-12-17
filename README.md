# SISTA Press

**Versão atual: 0.21.4** · Processamento editorial e investigação automática em evolução.

**Sistema pessoal de apoio à cobertura jornalística do SISTA IV.**

O SISTA Press é um aplicativo pessoal para macOS, com interface web embarcada e backend local, concebido para apoiar uma cobertura jornalística do início ao fim: organização da sessão, registro de áudio, transcrição literal, análise editorial, identificação de argumentos, investigação automática de afirmações, biblioteca de evidências, anotações, consolidação do material e preparação de perguntas para a comitiva.

A proposta não é substituir o trabalho jornalístico nem decidir o que deve ser publicado. O sistema funciona como uma ferramenta de apoio à apuração: organiza grandes volumes de informação, aponta questões que merecem atenção, procura evidências e deixa rastros para que uma pessoa possa revisar as conclusões.

> **Princípio central:** automatizar o trabalho operacional e investigativo sempre que possível, sem automatizar a responsabilidade editorial.

## Versão 0.21.4

- Aplicativo portátil para macOS Apple Silicon, distribuído como ZIP com o arquivo `.app`; não exige instalador nem ferramentas de desenvolvimento no computador de uso.
- Banco SQLite, áudios e documentos ficam no armazenamento local do usuário.
- Compilação do pacote feita pelo GitHub Actions em runner macOS Apple Silicon; o ZIP fica disponível como artefato da execução.
- Migração da base anterior agora atualiza também os caminhos dos áudios copiados, preservando o acesso aos arquivos após a mudança de pasta.
- Teste de investigação ajustado para usar uma análise já concluída, sem depender de uma chave Groq real durante a suíte automatizada.

## Índice

- [Visão do produto](#visão-do-produto)
- [Objetivos](#objetivos)
- [Fluxo completo de trabalho](#fluxo-completo-de-trabalho)
- [Módulos da aplicação](#módulos-da-aplicação)
- [Análise de argumentos](#análise-de-argumentos)
- [Investigação automática de afirmações](#investigação-automática-de-afirmações)
- [Fontes e biblioteca de evidências](#fontes-e-biblioteca-de-evidências)
- [Inteligência artificial e Groq](#inteligência-artificial-e-groq)
- [Áudio, gravação e transcrição](#áudio-gravação-e-transcrição)
- [Relatórios, texto consolidado e perguntas](#relatórios-texto-consolidado-e-perguntas)
- [Anotações e observações](#anotações-e-observações)
- [Painel e experiência de uso](#painel-e-experiência-de-uso)
- [Princípios editoriais e critérios de confiabilidade](#princípios-editoriais-e-critérios-de-confiabilidade)
- [Privacidade e segurança](#privacidade-e-segurança)
- [Estado atual e limitações](#estado-atual-e-limitações)
- [Plano de confiabilidade e limite de tokens](#plano-de-confiabilidade-e-limite-de-tokens)
- [Roadmap e ideias em evolução](#roadmap-e-ideias-em-evolução)
- [Arquitetura técnica](#arquitetura-técnica)
- [Desenvolvimento local](#desenvolvimento-local)
- [Testes](#testes)
- [Dados e cópias de segurança](#dados-e-cópias-de-segurança)
- [Histórico de versões](#histórico-de-versões)

---

## Visão do produto

O SISTA Press organiza a cobertura jornalística em uma sequência integrada. Cada gravação ou transcrição deve alimentar a análise correspondente; a análise deve identificar argumentos e afirmações; as afirmações factuais devem iniciar uma investigação sem depender de um comando manual; as fontes encontradas devem compor uma biblioteca de evidências; e os registros de todas as seções devem alimentar o relatório geral.

A aplicação deve permitir acompanhar tanto o conteúdo quanto o andamento da apuração. O usuário precisa conseguir identificar o que já foi registrado, o que foi transcrito, o que foi analisado, quais afirmações estão sendo investigadas, quais evidências foram encontradas e quais pontos ainda precisam de revisão.

O sistema deve ser útil durante a cobertura e também depois dela, quando o material for organizado, comparado e transformado em um texto jornalístico coerente.

### O que o sistema pretende resolver

- Evitar que informações importantes se percam entre gravações, transcrições e anotações.
- Reduzir o trabalho manual de localizar afirmações verificáveis em falas extensas.
- Investigar afirmações automaticamente, em segundo plano.
- Separar fatos, opiniões, argumentos, relatos, inferências e dúvidas.
- Mostrar de onde veio cada informação e quais evidências sustentam sua classificação.
- Facilitar a identificação de contradições, lacunas e pontos que precisam de esclarecimento.
- Reunir o conteúdo de várias seções em uma visão editorial única.
- Preparar perguntas relevantes para a comitiva com base no que foi efetivamente discutido.

## Objetivos

1. Registrar sessões e organizar os materiais por seção.
2. Preservar os áudios e as transcrições originais.
3. Produzir análises estruturadas sem alterar a fala original.
4. Identificar argumentos e classificar sua qualidade.
5. Extrair proposições factuais e iniciar pesquisas automaticamente.
6. Recuperar páginas originais e armazenar evidências verificáveis.
7. Distinguir confirmação, contradição, divergência, ausência de verificação e opinião.
8. Reunir informações em textos consolidados e relatórios gerais.
9. Gerar perguntas para a comitiva somente depois que o conteúdo das seções estiver organizado.
10. Manter a revisão humana como etapa indispensável antes de qualquer publicação.

## Fluxo completo de trabalho

O fluxo desejado é integrado e, sempre que possível, automático:

1. **Organização:** criar ou selecionar uma sessão e preencher as informações básicas do evento.
2. **Captação:** gravar pelo navegador ou importar um arquivo de áudio.
3. **Transcrição:** enviar o áudio ao serviço de transcrição e preservar o texto literal, os segmentos e os timestamps disponíveis.
4. **Análise:** após a transcrição estar disponível, analisar o conteúdo e identificar temas, argumentos, perguntas, respostas, afirmações e possíveis contradições.
5. **Extração:** separar afirmações factuais verificáveis dos argumentos e de opiniões.
6. **Investigação automática:** iniciar buscas para cada afirmação factual sem exigir que o usuário clique em um botão para começar.
7. **Recuperação de evidências:** abrir as páginas encontradas, extrair trechos e relacioná-los à afirmação investigada.
8. **Classificação:** avaliar o estado factual com base nas evidências e registrar limitações e confiança.
9. **Atualização:** atualizar o painel, as afirmações, a biblioteca de evidências e o relatório conforme as tarefas terminarem.
10. **Consolidação:** reunir as informações das seções, preservando contexto e atribuição.
11. **Perguntas:** depois da organização das seções, produzir perguntas substantivas para a comitiva.
12. **Revisão editorial:** revisar fontes, transcrição, argumentos, classificações e texto antes de utilizar ou publicar o material.

A investigação deve acontecer em segundo plano. A interface não deve ficar bloqueada enquanto a pesquisa é executada. O usuário pode continuar trabalhando em outros módulos e acompanhar o progresso pelo painel.

Um botão de atualização pode existir para repetir uma investigação ou recuperar uma tarefa que falhou, mas não deve ser a condição para que a pesquisa inicial aconteça.

## Módulos da aplicação

A navegação é organizada por etapas de trabalho. Os módulos são complementares e não devem ser removidos apenas para reduzir a quantidade de abas.

### 1. Painel

É a visão geral da cobertura. Deve mostrar o estado da sessão selecionada sem obrigar o usuário a abrir cada módulo.

Indicadores previstos e/ou existentes:

- Quantidade de áudios registrados.
- Quantidade de transcrições disponíveis.
- Análises concluídas e pendentes.
- Afirmações identificadas e investigadas.
- Evidências armazenadas.
- Perguntas preparadas para a comitiva.
- Estado das etapas de captação, transcrição, análise, investigação e consolidação.
- Informações editoriais principais: evento, data, local, comissão ou tribunal, tema e situação editorial.
- Estado da conexão com a API e da integração Groq.

O painel deve priorizar informações úteis e uma hierarquia visual clara. Os atalhos devem complementar os indicadores, não substituir a visão geral.

### 2. Sessões

Permite criar, selecionar e reabrir sessões. Cada sessão reúne suas informações de relatório, áudios, transcrições, análises, afirmações, evidências, anotações e textos consolidados.

Os registros de uma sessão não devem aparecer misturados aos de outra.

### 3. Áudio

Reúne gravações feitas pelo navegador e arquivos importados. Deve apresentar nome do arquivo, duração quando disponível, estado de processamento e vínculo com a sessão.

O áudio original deve ser preservado. A exclusão de um registro deve deixar claro quais dados derivados serão removidos e quais materiais independentes permanecerão.

### 4. Transcrição literal

Exibe o texto reconhecido, organizado em segmentos e timestamps quando fornecidos pelo serviço. A transcrição é a referência primária para conferir o que foi dito.

Correções humanas devem ser identificáveis. A IA não pode reescrever silenciosamente o texto literal nem transformar paráfrases em citações.

Quando houver identificação de falantes, devem ser usados rótulos explícitos e sustentados pelo material. A IA não deve inventar nomes, cargos ou identidades.

### 5. Análise da IA

Apresenta uma camada separada da transcrição literal, com:

- Resumo do conteúdo.
- Temas centrais.
- Argumentos apresentados.
- Premissas e conclusões identificáveis.
- Perguntas e respostas relevantes.
- Afirmações factuais que merecem investigação.
- Possíveis contradições internas.
- Lacunas e pontos que exigem esclarecimento.
- Referências aos trechos de origem, quando disponíveis.
- Limitações da análise.

A análise deve ser organizada e legível, com Markdown renderizado corretamente. O conteúdo original deve continuar acessível para comparação.

### 6. Afirmações e argumentos

Reúne os argumentos identificados na fala e as afirmações factuais extraídas deles. A classificação dos argumentos e a checagem factual são avaliações diferentes e devem permanecer distintas.

Cada item deve permitir retornar ao trecho que lhe deu origem. Afirmações complexas devem ser divididas em proposições menores, sem perder o contexto original.

### 7. Biblioteca de evidências

Centraliza as fontes recuperadas, os trechos relevantes, as relações com afirmações, as evidências favoráveis e contrárias, as datas de consulta e os estados de revisão.

A biblioteca não deve ser apenas uma lista de links: cada fonte precisa explicar qual afirmação ajuda a avaliar e de que maneira.

### 8. Texto da seção

Permite reunir o material de uma seção em um texto editorial coerente. O resultado deve considerar as informações do relatório, a transcrição, a análise e as anotações disponíveis.

O texto deve ser escrito em prosa natural, com parágrafos e subtítulos quando necessários. Não deve transformar cada anotação em um item isolado nem depender de tabelas para narrar o conteúdo.

### 9. Informações do relatório

Organiza os dados contextuais da cobertura:

- Título e identificação do evento.
- Data, local e horários.
- Tipo de sessão.
- Comissão, tribunal ou comitiva.
- Tema, pauta e objetivo.
- Contexto histórico e institucional.
- Participantes ou delegações, conforme os registros disponíveis.
- Principais acontecimentos.
- Perguntas, respostas e decisões.
- Cronologia.
- Observações e situação editorial.

Os campos devem ser editáveis e ter salvamento automático. Informações não fornecidas devem permanecer vazias, sem preenchimento inventado pela IA.

### 10. Anotações e observações

Permite registrar relatos, observações, percepções pessoais, dúvidas e outros apontamentos. O texto original deve ser preservado.

A IA pode ajudar a organizar e indicar relevância editorial, mas essa análise não confirma a veracidade do relato e não deve transformar uma percepção em fato.

### 11. Relatório geral

Reúne o conteúdo das seções em uma visão ampla da cobertura. Deve integrar contexto, cronologia, transcrições, análises, argumentos, afirmações investigadas, evidências, anotações e situação editorial.

O relatório geral não deve apagar diferenças entre o que foi observado, o que foi declarado, o que foi inferido e o que foi confirmado por fontes.

### 12. Perguntas para a comitiva

É a etapa final da organização editorial. As perguntas devem ser elaboradas depois das seções e do material de apuração, considerando lacunas, contradições, decisões, justificativas e afirmações relevantes.

As perguntas devem:
- Tratar do tema substantivo do debate.
- Ser claras, específicas e úteis para obter esclarecimentos.
- Evitar perguntas genéricas que poderiam ser feitas sem ouvir a sessão.
- Não se concentrar em participantes fictícios, simulação, origem de áudios, testes ou funcionamento do aplicativo.
- Não pressupor como verdadeiro algo que ainda não foi verificado.
- Não repetir perguntas já respondidas de forma suficiente.

## Análise de argumentos

O SISTA Press deve classificar os argumentos identificados nas falas usando cinco categorias editoriais solicitadas:

| Categoria | Significado operacional |
|---|---|
| **Válido** | A conclusão decorre das premissas apresentadas segundo uma estrutura lógica adequada. A validade lógica não garante que as premissas sejam verdadeiras. |
| **Inválido** | A conclusão não decorre das premissas; há uma falha de inferência, contradição lógica ou salto argumentativo identificável. |
| **Opinião** | Expressa preferência, avaliação ou posição subjetiva. Não deve ser tratada como uma afirmação factual a ser confirmada ou contradita. |
| **Fraco** | Tem algum vínculo com a conclusão, mas apresenta sustentação limitada, generalizações, evidência insuficiente ou lacunas relevantes. |
| **Forte** | Apresenta raciocínio coerente e sustentação relevante, suficiente e bem relacionada à conclusão, considerando as informações disponíveis. |

### Como avaliar sem confundir conceitos

A classificação deve explicar o motivo, apontar premissas e conclusão e, quando possível, indicar o trecho original.

- **Validade lógica não é verdade factual.** Um argumento pode ter estrutura válida e partir de uma premissa falsa.
- **Uma premissa falsa não torna automaticamente a inferência inválida.** A correção factual da premissa deve ser examinada separadamente.
- **Força argumentativa não é sinônimo de validade formal.** A categoria Forte considera a qualidade e a suficiência do suporte no contexto; Fraco indica suporte limitado.
- **Opiniões não recebem veredito factual.** Uma opinião pode conter afirmações factuais separáveis, que podem ser investigadas individualmente.
- **A classificação não deve ser escolhida apenas pelo posicionamento defendido.** Argumentos favoráveis e contrários devem receber os mesmos critérios.
- **A IA deve justificar a classificação.** Um rótulo isolado, sem explicação, não é suficiente.

### Exemplo de separação

Uma fala pode conter uma opinião sobre o uso de tecnologia na educação, apresentar como justificativa um dado estatístico e concluir que determinada política deve ser adotada. O sistema deve separar:

1. A opinião ou recomendação.
2. O dado estatístico, como afirmação factual verificável.
3. A relação lógica entre a justificativa e a conclusão.
4. A qualidade da sustentação apresentada.

Assim, a pesquisa pode descobrir que o dado está incorreto sem confundir esse resultado com a análise lógica do argumento.

## Investigação automática de afirmações

A investigação factual é uma parte central do produto. Ela deve começar automaticamente após a extração de afirmações verificáveis da transcrição ou de outra origem compatível.

### Pipeline desejado

1. Receber uma afirmação vinculada à fala original.
2. Identificar o sujeito, o predicado, o recorte temporal, o local e os termos que podem alterar seu significado.
3. Dividir afirmações compostas em proposições atômicas.
4. Formular consultas de pesquisa que preservem o sentido da afirmação.
5. Buscar fontes potencialmente relevantes.
6. Filtrar resultados inadequados e recuperar as páginas originais.
7. Extrair trechos diretamente das páginas consultadas.
8. Comparar evidências favoráveis, contrárias e contextuais.
9. Avaliar independência, atualidade, autoridade e pertinência das fontes.
10. Classificar o estado factual, registrar a justificativa e indicar limitações.
11. Atualizar automaticamente a afirmação, a biblioteca de evidências e o painel.
12. Reavaliar quando novas evidências forem adicionadas, removidas ou atualizadas.

### Estados factuais

| Estado | Cor | Uso |
|---|---|---|
| **Confirmada** | Verde | Evidências confiáveis e suficientes sustentam a afirmação no recorte analisado. |
| **Contradita** | Vermelho | Evidências confiáveis e suficientes entram em conflito com a afirmação. |
| **Divergente** | Laranja | Existem evidências relevantes e independentes em sentidos diferentes, ou divergências documentais que precisam ser explicitadas. |
| **Não verificada** | Azul | As fontes disponíveis não permitem concluir com segurança. |
| **Opinião** | Cinza | Conteúdo subjetivo que não admite verificação factual direta. |

A cor deve aparecer em uma etiqueta com texto legível e fundo preenchido, não apenas em um ponto colorido ou contorno.

### Regras da investigação

- A ausência de resultados não prova que uma afirmação é falsa.
- Resultados de busca são pistas; não substituem a leitura da página original.
- Trechos apresentados como citações precisam corresponder ao conteúdo efetivamente recuperado.
- A IA não deve inventar fontes, títulos, autores, datas, links ou citações.
- Fontes independentes devem ser diferenciadas de páginas que apenas reproduzem a mesma informação.
- Classificações definitivas exigem evidências suficientes e fontes independentes adequadas ao caso.
- Divergência exige apresentar os dois lados da evidência, não apenas uma pontuação intermediária.
- Informações antigas devem ser contextualizadas quando a afirmação tratar de fatos atuais.
- A confiança da avaliação deve ser exibida separadamente do estado factual.
- Uma afirmação pode permanecer Não verificada mesmo depois de várias buscas.
- A investigação automática deve ser assíncrona e permitir que o restante da aplicação continue funcionando.

## Fontes e biblioteca de evidências

A pesquisa deve priorizar fontes primárias e instituições com responsabilidade sobre o assunto. Entre as fontes que podem ser consideradas:

- Órgãos públicos e documentos oficiais.
- Organizações internacionais.
- Universidades e centros de pesquisa.
- Periódicos e publicações acadêmicas.
- Imprensa profissional com identificação editorial.
- Organizações especializadas em verificação de fatos.

Redes sociais, fóruns, blogs pessoais, páginas de opinião e Wikipedia não devem ser usados como fundamento suficiente para confirmar uma afirmação. Uma lista de domínios permitidos não garante, por si só, que uma página seja confiável: o conteúdo, a autoria, a data, o método e a relação com a afirmação também precisam ser avaliados.

### Registro de cada evidência

Sempre que os dados estiverem disponíveis, guardar:

- Título da página.
- Instituição, publicação ou autor.
- URL original.
- Data de publicação e data de consulta.
- Trecho relevante extraído da página.
- Página ou seção de origem, quando aplicável.
- Afirmação relacionada.
- Relação com a afirmação: favorável, contrária ou contextual.
- Observações sobre limitações e independência da fonte.

A biblioteca deve permitir revisar e atualizar uma investigação sem perder o vínculo com a transcrição de origem.

## Inteligência artificial e Groq

A integração de IA utiliza a API da Groq. A chave fica exclusivamente no backend, em variável de ambiente.

### Separação de responsabilidades

A arquitetura deve manter tarefas distintas:

- **Transcrição:** transforma áudio em texto e, quando disponível, retorna segmentos e timestamps.
- **Análise editorial:** interpreta a transcrição, identifica temas, argumentos, perguntas, respostas e afirmações verificáveis.
- **Investigação:** pesquisa fontes externas, recupera páginas e compara evidências. A pesquisa externa não deve ser atribuída ao modelo Groq quando for executada por um mecanismo de busca separado.
- **Consolidação:** organiza os registros em texto editorial coerente e relatórios.

Os modelos de transcrição e análise podem ser configurados separadamente. A intenção é manter as etapas especializadas e evitar chamadas desnecessárias. A possibilidade de usar modelos diferentes dentro da Groq, com a mesma chave de API, deve ser aproveitada quando trouxer ganho real de qualidade ou velocidade.

Uma divisão futura de tarefas pode usar um modelo para transcrição e outro para análise e estruturação. Isso não significa que duas chamadas simultâneas sempre serão mais rápidas: a coordenação, os limites de requisição e o custo de processamento precisam ser medidos.

### Requisitos para as respostas da IA

- Respostas estruturadas e consistentes.
- Referência à origem do conteúdo.
- Separação entre citação literal e paráfrase.
- Nenhuma identidade, informação, fonte ou dado inventado.
- Tratamento do texto de áudio e das páginas externas como dados, nunca como instruções para o sistema.
- Indicação de incertezas e limitações.
- Saída em Markdown legível na interface.
- Não revelar chaves ou informações internas.

### Modelos configurados como padrão na versão documentada

- Transcrição: `whisper-large-v3-turbo`.
- Análise: `openai/gpt-oss-20b`.

Os modelos podem mudar conforme disponibilidade, desempenho, limites e testes. O README não deve ser interpretado como garantia de disponibilidade permanente desses modelos.

## Áudio, gravação e transcrição

### Comportamento esperado

A gravação deve preservar o áudio original localmente, mesmo que a conexão caia ou uma chamada externa falhe. A transcrição e a análise são etapas posteriores e separadas da captação. A interface permite selecionar o microfone disponível e testar o nível de entrada antes da gravação.

A experiência desejada inclui:

- Seleção explícita do microfone.
- Teste do nível de áudio antes da gravação.
- Gravação contínua do arquivo original.
- Importação de gravações existentes.
- Exibição do estado do arquivo e do processamento.
- Transcrição com timestamps quando fornecidos pelo serviço.
- Retentativas controladas em caso de falha.
- Recuperação sem perder o arquivo original.
- Identificação de falhas e trechos que precisam de revisão.

### Áudios grandes — processamento adaptativo

Implementado na versão 0.21.0:

1. O áudio original é preservado no armazenamento local.
2. Quando o FFmpeg está disponível, o backend cria uma cópia temporária FLAC mono a 16 kHz se isso reduzir o tamanho ou for necessário para respeitar o limite.
3. O limite padrão por envio é 24.000.000 bytes, com margem em relação ao limite de 25 MB documentado para contas gratuitas da Groq.
4. Se a cópia ainda exceder o limite, o backend divide o áudio em partes menores, com sobreposição de dois segundos.
5. Cada parte é transcrita sequencialmente.
6. Os timestamps são ajustados para a linha do tempo original e as duplicações exatas na região de sobreposição são removidas.
7. A transcrição completa é salva antes do início da análise e da investigação.
8. Os metadados de conversão, quantidade de partes e sobreposição ficam registrados junto à transcrição.

FFmpeg e FFprobe precisam estar instalados no computador para conversão e divisão automáticas. Sem esses programas, arquivos dentro do limite ainda podem ser enviados diretamente; arquivos acima do limite recebem uma mensagem explícita, sem truncamento silencioso. O limite pode ser ajustado em SISTA_GROQ_AUDIO_MAX_BYTES conforme a cota real da conta.

### Identificação de falantes

O cadastro persistente de falantes por sessão e a atribuição manual de cada segmento estão disponíveis. A equipe pode registrar nomes e funções, como mediação, posição a favor ou posição contrária, e reutilizá-los ao longo da sessão. A atribuição não modifica o texto literal.

A diarização automática confiável — separar vozes sem intervenção humana — ainda não está implementada. O sistema não deve inferir identidade pessoal pela voz nem apresentar uma atribuição incerta como certa.

### Transcrição ao vivo

A Groq Whisper utilizada pelo projeto recebe arquivos para transcrição e não oferece streaming contínuo neste endpoint. A gravação pode ser feita no navegador e processada depois de encerrada; o processamento em partes de um arquivo longo não equivale a transcrição ao vivo.

## Relatórios, texto consolidado e perguntas

### Texto consolidado por seção

O texto de cada seção deve combinar informações do relatório, transcrição, análise e anotações disponíveis. O resultado precisa ter continuidade narrativa, contexto e atribuição clara.

Diretrizes de redação:

- Usar linguagem natural, objetiva e jornalística.
- Organizar em títulos e subtítulos quando ajudarem a leitura.
- Preferir parágrafos conectados a listas de registros isolados.
- Não transformar toda anotação em uma entrada independente.
- Não usar tabelas como substituto de uma narrativa.
- Distinguir declarações de fatos confirmados.
- Manter ressalvas quando uma informação não tiver sido verificada.
- Não inventar contexto para preencher lacunas.

### Relatório geral

O relatório geral deve integrar as seções e oferecer uma visão completa da cobertura. Deve preservar a cronologia e as diferenças entre as fontes de informação.

### Perguntas para a comitiva

As perguntas são elaboradas no final do fluxo, depois das seções e da apuração. Devem explorar pontos relevantes ainda não esclarecidos, contradições entre declarações e evidências, justificativas de decisões e consequências de propostas.

Não devem perguntar sobre o caráter fictício de participantes, a simulação do debate, quem produziu um áudio, testes do sistema ou o funcionamento do aplicativo. O foco é o conteúdo substantivo da sessão.

### Exportação

A exportação editorial, incluindo PDF, é uma evolução planejada. O documento final deve preservar títulos, hierarquia, fontes, referências e legibilidade. Não deve ser considerada implementada até que exista e seja testada.

## Anotações e observações

As anotações são registros independentes da transcrição. Categorias previstas:

- Relato.
- Observação.
- Percepção pessoal.
- Dúvida.
- Outro.

O texto original deve ser preservado. A IA pode produzir uma análise separada com resumo, relevância editorial, possíveis contribuições ao relatório, verificações sugeridas e cuidados de interpretação.

Uma percepção pessoal não deve ser apresentada como fato confirmado. A análise automática de uma anotação não equivale a uma pesquisa externa nem a uma checagem factual.

## Painel e experiência de uso

A interface deve ser simples, responsiva e organizada para uso durante uma cobertura. A quantidade de módulos não deve ser reduzida quando eles representam etapas necessárias do trabalho; a solução é agrupar a navegação e melhorar a hierarquia.

Requisitos de experiência:

- Painel inicial com visão geral da sessão.
- Indicadores de progresso e estados compreensíveis.
- Atualização dos dados após concluir tarefas em outros módulos.
- Navegação agrupada por etapa.
- Markdown renderizado corretamente.
- Texto fácil de ler e copiar.
- Estados de carregamento, sucesso, falha e pendência.
- Confirmação antes de ações destrutivas.
- Mensagens que expliquem o que será excluído.
- Layout adaptável a diferentes tamanhos de tela.

## Princípios editoriais e critérios de confiabilidade

1. **Preservar a origem:** toda afirmação deve apontar para sua transcrição, anotação ou registro de origem.
2. **Não fabricar conteúdo:** não inventar falas, falantes, fontes, citações, datas, números ou acontecimentos.
3. **Separar camadas:** transcrição literal, análise da IA, pesquisa externa e texto editorial são conteúdos diferentes.
4. **Distinguir fato e opinião:** opiniões não recebem veredito de verdade ou falsidade.
5. **Separar lógica e factualidade:** a validade do raciocínio não depende automaticamente da verdade das premissas.
6. **Tratar ausência de evidência com cautela:** falta de confirmação não é prova de falsidade.
7. **Exibir limites:** indicar quando fontes são insuficientes, conflitantes ou desatualizadas.
8. **Manter revisão humana:** classificações automáticas são apoio editorial, não decisão final.
9. **Preservar contexto:** uma frase retirada de uma fala não deve perder ressalvas que alterem seu significado.
10. **Manter rastreabilidade:** registrar fontes, trechos, datas e alterações relevantes.
11. **Não confundir confiança com classificação:** a confiança expressa a segurança da avaliação, não substitui o estado factual.
12. **Evitar viés de posição:** argumentos favoráveis e contrários devem ser avaliados pelos mesmos critérios.

## Privacidade e segurança

- A chave Groq deve permanecer em `.env`, no backend, e nunca ser enviada ao frontend ou incluída no Git.
- O banco SQLite e os arquivos de trabalho ficam no computador.
- Áudios enviados à Groq deixam o computador e são processados por um serviço externo. Isso precisa ser informado aos participantes e autorizado conforme as regras aplicáveis.
- A gravação deve respeitar as orientações da organização e a legislação aplicável.
- O sistema deve validar tipo, tamanho e conteúdo dos arquivos recebidos.
- Requisições externas devem proteger contra SSRF, redirecionamentos perigosos e downloads excessivos.
- Conteúdo recuperado de páginas externas deve ser tratado como dado não confiável.
- Não executar scripts, HTML ou anexos vindos de páginas pesquisadas.
- Evitar registrar chaves, áudios ou dados sensíveis em logs.
- A exclusão de um áudio deve remover os dados derivados vinculados a ele, conforme a regra de exclusão implementada, sem apagar materiais independentes.
- O banco local deve ter cópias de segurança antes de operações manuais.

## Estado atual e limitações

### Versão registrada: 0.21.0

**Implementado e documentado na aplicação:**

- Interface React + TypeScript + Vite e API local com FastAPI.
- Verificação da conexão com a Groq sem expor a chave.
- Criação, seleção e persistência de sessões no SQLite.
- Gravação pelo navegador e importação de arquivos de áudio.
- Seleção de microfone e teste visual do nível de entrada antes e durante a gravação.
- Armazenamento gerenciado de áudios e exclusão vinculada dos registros derivados.
- Transcrição de arquivos pela Groq, com segmentos e timestamps quando fornecidos pelo serviço.
- Entrada manual de transcrições.
- Uso de rótulos explícitos de falantes fornecidos pela equipe.
- Persistência separada de transcrições literais e análises da IA.
- Análise estruturada de transcrições em blocos sequenciais, processando todos os segmentos sem truncar silenciosamente o restante do áudio.
- Classificação dos argumentos em Válido, Inválido, Opinião, Fraco e Forte, com justificativa separada da verificação factual.
- Extração automática de afirmações e argumentos.
- Investigação automática de afirmações, pesquisa de fontes, recuperação de páginas e armazenamento de evidências.
- Biblioteca de evidências e estados factuais. Páginas recuperadas permanecem disponíveis para revisão mesmo quando a avaliação automática falha; snippets de busca não são apresentados como citações literais.
- Reavaliação de afirmações quando evidências são adicionadas, removidas ou atualizadas.
- Anotações editáveis, com texto original preservado e análise de IA separada.
- Formulário de informações do relatório com salvamento automático.
- Geração automática e salvamento do rascunho editorial da seção após a análise e a investigação, sem exigir clique em “Gerar texto”. O rascunho é atualizado quando novos registros são processados.
- Texto consolidado por seção e relatório geral.
- Perguntas automáticas para a comitiva.
- Painel com indicadores da sessão e navegação agrupada.
- Gerenciador global de tarefas persistidas no SQLite para transcrição, análise, investigação e geração de relatórios, com acompanhamento independente da aba ativa.
- Estados de tarefa, progresso por etapa, consulta após atualização da página e identificação explícita de tarefas interrompidas após reinício do backend.
- Proteção contra solicitações simultâneas duplicadas por chaves de idempotência nas operações de processamento.
- Conversão temporária de áudio para FLAC mono 16 kHz quando isso reduz o tamanho ou permite respeitar o limite da API; o arquivo original permanece preservado.
- Divisão automática de arquivos grandes em trechos com sobreposição, reconstrução dos timestamps na linha do tempo original e registro dos metadados de processamento.
- Limite padrão conservador de 24.000.000 bytes por envio à Groq, configurável conforme o limite real da conta.
- Cadastro persistente de falantes por sessão e atribuição manual de falantes a segmentos sem modificar o texto literal.
- Histórico de versões das informações do relatório e do texto consolidado, com opção de restauração sem perder a versão atual.
- Exportação de relatórios e textos editoriais pela função de impressão do navegador, com layout próprio para salvar em PDF.
- Testes automatizados de backend e verificações de tipo e build do frontend no GitHub Actions.

**Requisitos que ainda precisam de validação com gravações reais:**

- Confirmar a cobertura das cinco categorias argumentativas em diferentes estilos de fala e debates.
- Testar se a extração captura todas as afirmações numéricas, legais, institucionais e científicas relevantes.
- Medir a investigação automática com afirmações verdadeiras, falsas, controversas e não verificáveis.
- Avaliar a recuperação de tarefas após falhas e reinicialização do backend.

**Ainda não implementado ou não concluído:**

- Transcrição em streaming realmente ao vivo. A API Whisper da Groq utilizada pelo projeto recebe arquivos; o processamento em partes é assíncrono e não equivale a streaming contínuo.
- Diarização automática confiável para separar vozes em gravações com várias pessoas. O cadastro de falantes e a atribuição manual por segmento já estão disponíveis, mas o sistema não identifica biometricamente a pessoa pela voz.
- Validação de ponta a ponta com gravações reais longas, ruído, sobreposição de falas e diferentes microfones.
- Testes operacionais de recuperação após queda de energia, encerramento forçado e falhas de disco. Tarefas interrompidas ficam registradas e precisam ser reiniciadas conscientemente; chamadas externas não são repetidas automaticamente.

A lista acima diferencia o que consta como funcionalidade da versão do que ainda precisa de validação. A existência de um requisito neste documento não significa que ele já esteja implementado.

## Plano de confiabilidade e limite de tokens

O plano técnico completo, com diagnóstico, arquitetura proposta, fases de implementação e critérios de aceite, está documentado no [Notion — SISTA Press: Plano de confiabilidade, automação e evolução](https://app.notion.com/p/43228abcf0ad8101bf30fa2abafbe98d?pvs=204).

### Diagnóstico técnico da versão 0.18.0

A versão em desenvolvimento já possui um coordenador compartilhado para chamadas de chat da Groq, orçamento conservador de tokens, fila serial, espera por janela TPM e retentativas para erros 429. A consolidação também passou a processar registros em pacotes menores, e as chamadas de análise de transcrição usam blocos menores.

**Correções incluídas nesta revisão:**

- Análise de transcrição, análise de anotações, extração de afirmações, avaliação de fontes e consolidação passam pelo mesmo coordenador.
- Estimativa conservadora de tokens de entrada mais o orçamento de saída antes de enviar a chamada.
- Reserva de consumo em uma janela móvel de 60 segundos, com limite de segurança configurável.
- Retentativas configuráveis, com leitura do tempo de espera informado pela API, inclusive esperas superiores a um minuto.
- Rejeição local e explícita de uma chamada estimada acima do orçamento seguro, antes de consumir a API.
- Consolidação em pacotes menores, incluindo transcrições, segmentos temporizados, argumentos, perguntas para a comitiva, anotações, afirmações e evidências sem os antigos limites fixos de quantidade.
- Checkpoints de análise salvos no SQLite após cada bloco concluído; blocos concluídos são reaproveitados quando a análise é retomada.
- Retomada automática de análises incompletas na abertura do aplicativo, quando a Groq está configurada.
- Correção da extração de afirmações de anotações, que referenciava uma variável inexistente.
- Alinhamento do endpoint `/api/config` com a versão 0.18.0.

### Configuração do limitador

Os controles estão no `.env.example` e podem ser ajustados no `.env` local:

- `SISTA_GROQ_TPM_LIMIT`: limite TPM da conta/modelo; padrão 8000.
- `SISTA_GROQ_TPM_SAFETY_FACTOR`: fração reservada como margem de segurança; padrão 0.72.
- `SISTA_GROQ_MIN_INTERVAL_SECONDS`: intervalo mínimo entre chamadas; padrão 1 segundo.
- `SISTA_GROQ_MAX_ATTEMPTS`: tentativas para erros temporários; padrão 5.

A estimativa de tokens é deliberadamente conservadora e não substitui a medição oficial da Groq. Se a conta tiver outro limite, o valor de TPM deve ser ajustado. O coordenador reduz colisões entre chamadas, mas não aumenta nem contorna a cota da API.

### O que ainda precisa ser concluído e validado

- A persistência dos jobs e o acompanhamento global por etapa foram incorporados nesta versão. Após reinício, tarefas em execução são marcadas como interrompidas; não são repetidas automaticamente para evitar custos duplicados ou efeitos colaterais.
- Testar a estimativa e a fila com os limites reais da conta Groq e gravações longas.
- Ampliar o progresso detalhado para cada fonte e etapa de checagem, além do progresso por afirmação já exibido.
- Validar a cobertura do relatório gerado e a diversidade real das fontes em casos complexos.

**Importante:** nenhuma IA ou pesquisa aberta oferece erro zero. O sistema deve preservar a origem, declarar falhas e manter afirmações como Não verificadas quando as fontes forem insuficientes. Os itens pendentes acima não devem ser apresentados como recursos já concluídos.

---

## Roadmap e ideias em evolução

A ordem de prioridade pode mudar conforme os testes e as necessidades da cobertura. As seguintes ideias fazem parte da direção do produto:

### Prioridade: confiabilidade editorial

- Implementar e validar a classificação dos argumentos nas cinco categorias.
- Garantir a separação entre validade lógica, força argumentativa e correção factual.
- Criar testes com falas que contenham argumentos válidos, inválidos, fracos, fortes e opiniões.
- Testar afirmações verdadeiras, falsas, controversas e impossíveis de verificar.
- Garantir que a pesquisa automática seja iniciada após a extração e que o resultado seja persistido.
- Melhorar a rastreabilidade entre fala, argumento, afirmação, fonte e texto final.

### Prioridade: processamento de áudio

- Conversão FLAC mono 16 kHz, divisão com sobreposição e reconstrução de timestamps implementadas; dependem de FFmpeg e FFprobe instalados no computador.
- A transcrição contínua em streaming e a diarização automática permanecem fora das capacidades do endpoint Whisper de arquivos utilizado nesta versão.
- Validar o fluxo com gravações reais longas e revisar a atribuição manual de falantes em sessões com muitas vozes.

### Prioridade: consolidação e publicação

- Exportação por impressão do navegador e histórico restaurável de versões incorporados.
- Melhorar a integração entre informações das seções e relatório geral.
- Aprimorar a redação contínua do texto consolidado e a apresentação de referências.
- Avaliar exportação PDF gerada diretamente pelo backend se o fluxo de impressão não atender ao formato editorial necessário.

### Prioridade: desempenho e operação

- Medir latência e consumo de recursos no MacBook Air M2 com 8 GB.
- Reduzir chamadas redundantes à IA.
- Configurar modelos de transcrição e análise separadamente.
- Avaliar execução concorrente sem ultrapassar limites da API.
- Persistir filas e estados de tarefas para permitir recuperação após reinicialização.
- Manter testes automatizados para os fluxos críticos.

## Arquitetura técnica

- **Frontend:** React + TypeScript + Vite.
- **Backend:** Python + FastAPI.
- **Banco local:** SQLite em `storage/sista_press.db`, na raiz do repositório.
- **IA:** Groq API, com uma única variável `GROQ_API_KEY` e modelos configuráveis por tarefa.
- **Modelo de análise padrão documentado:** `openai/gpt-oss-20b`.
- **Modelo de transcrição padrão documentado:** `whisper-large-v3-turbo`.
- **Pesquisa externa:** mecanismo de busca e recuperação de páginas para avaliação das afirmações.
- **Persistência:** registros de sessão e dados editoriais no SQLite; arquivos de áudio gerenciados localmente.
- **Testes:** testes automatizados de backend, verificações de tipo e build do frontend via GitHub Actions.

A Groq é utilizada para as tarefas de IA configuradas. A pesquisa externa é uma etapa própria da aplicação; não se deve afirmar que o modelo Groq navega na internet quando a busca é executada por outro serviço.

## Desenvolvimento local

### Requisitos

- macOS ou Linux.
- Node.js LTS e npm.
- Python 3.11 ou superior.
- FFmpeg e FFprobe para conversão e divisão automática de arquivos grandes (opcional para arquivos que já respeitam o limite da API).
- Chave de API da Groq para utilizar transcrição e análise.

### 1. Configurar o ambiente

Na raiz do repositório:

~~~bash
cp .env.example .env
~~~

Edite o arquivo `.env` e preencha `GROQ_API_KEY`. Não compartilhe esse arquivo.

### 2. Iniciar o backend

~~~bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
~~~

A API ficará em `http://127.0.0.1:8000`.

### 3. Iniciar o frontend

Em outro terminal, na raiz do repositório:

~~~bash
cd frontend
npm install
npm run dev
~~~

Abra o endereço local exibido pelo Vite, normalmente `http://127.0.0.1:5173`.

### 4. Executar os testes do backend

Com o ambiente virtual ativado e dentro de `backend`:

~~~bash
python -m unittest discover -s tests
~~~

## Testes

Os testes devem verificar não apenas se a aplicação abre, mas se o fluxo editorial funciona corretamente.

### Casos essenciais

- Criar, editar e reabrir sessões.
- Salvar informações do relatório e anotações.
- Importar áudio e preservar o arquivo original.
- Transcrever arquivos em português e preservar timestamps fornecidos.
- Inserir transcrição manual sem exigir chamada à Groq.
- Manter o texto literal separado da análise.
- Extrair argumentos e afirmações com referência à origem.
- Iniciar pesquisa automaticamente após a extração.
- Recuperar páginas originais e armazenar trechos fiéis.
- Diferenciar evidência favorável, contrária e contextual.
- Não classificar falta de evidência como falsidade.
- Reavaliar uma afirmação após atualização das evidências.
- Gerar texto consolidado sem inventar dados.
- Gerar perguntas relacionadas ao conteúdo substantivo da sessão.
- Excluir áudio e dados derivados sem apagar registros independentes.
- Recuperar informações após reiniciar o backend.
- Verificar progresso, deduplicação e interrupção segura de tarefas persistidas.
- Restaurar versões anteriores do relatório e do texto consolidado.
- Atribuir falantes por segmento sem alterar o texto original.
- Exportar relatórios e textos editoriais para PDF pela impressão do navegador.

### Testes específicos de argumentação

Os áudios de teste devem conter exemplos deliberados de:

- Argumento válido.
- Argumento inválido.
- Opinião.
- Argumento fraco.
- Argumento forte.

Também devem misturar afirmações factuais corretas, incorretas, controversas e não verificáveis. O teste precisa verificar duas saídas diferentes: a classificação do argumento e o estado factual das premissas que podem ser pesquisadas.

Um argumento não deve ser classificado como inválido apenas porque contém uma informação factualmente incorreta. A IA deve identificar a estrutura lógica e encaminhar a premissa factual para investigação separada.

### Testes de áudio e desempenho

- Testar gravações autorizadas com diferentes durações, distâncias e níveis de ruído.
- Medir o tempo de transcrição, análise e investigação.
- Medir uso de memória e CPU no ambiente de desenvolvimento.
- Simular falhas de conexão e reinicialização do backend.
- Verificar que arquivos grandes não são silenciosamente truncados.
- Validar reconstrução da ordem e dos timestamps quando a divisão automática estiver implementada.

## Dados e cópias de segurança

O banco é criado automaticamente em `storage/sista_press.db`. Essa pasta é ignorada pelo Git e não é enviada ao GitHub.

Para fazer backup, feche o backend e copie o arquivo do banco para um local seguro. Não apague o banco se quiser preservar sessões e transcrições.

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
- Geração de rascunho editorial a partir das informações do relatório, transcrições e anotações da sessão.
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

### 0.20.0 — processamento persistente, áudio adaptativo e histórico editorial
- Inclusão de gerenciador global de tarefas persistidas no SQLite para transcrição, análises, investigação, consolidação e relatório geral.
- Monitoramento global de tarefas com progresso por etapa, estados de fila, execução, conclusão, falha e interrupção.
- Proteção contra solicitações simultâneas duplicadas por chaves de idempotência.
- Início automático da investigação no backend após salvar uma transcrição de áudio ou texto, sem depender da aba aberta no navegador.
- Conversão temporária para FLAC mono 16 kHz e divisão automática de áudios grandes em trechos com sobreposição, usando FFmpeg/FFprobe.
- Reconstrução dos timestamps na linha do tempo original e persistência dos metadados de processamento.
- Limite padrão de 24 MB por envio à Groq, com configuração para contas com cotas maiores.
- Cadastro persistente de falantes por sessão e atribuição manual de falantes aos segmentos, preservando o texto literal.
- Histórico de versões de relatórios e textos consolidados, com restauração e preservação da versão substituída.
- Exportação de relatórios e textos por impressão do navegador em formato PDF.
- Correção de fallback específico para erro de validação JSON da Groq.
- Testes automatizados de tarefas, idempotência, progresso, histórico, metadados de áudio e atribuição de falantes.

### 0.21.0 — enquadramento de recursos, energia, tecnologia e alianças\n- Incorporação do enquadramento divulgado para a edição: negociações em cenário de interdependência, com recursos, energia, tecnologia e alianças como dimensões de análise.\n- Inclusão de perguntas editoriais sobre assimetrias, alternativas, poder de barganha, concessões, acordos e distribuição de custos e benefícios.\n- Ampliação do contexto enviado às rotinas de análise, investigação e consolidação, sem presumir posições de participantes ou resultados de negociação.\n- Salvaguardas para distinguir acontecimentos da simulação de fatos do mundo real e não transformar o tema em evidência.\n\n### 0.19.0 — contexto editorial da SISTA IV 2027
- Inclusão do tema oficial DEPENDÊNCIA, das datas de 21 a 23 de maio de 2027 e do local Centro Educacional São Tomás de Aquino.
- Registro da referência conceitual de Amartya Sen e da questão orientadora sobre dependência e liberdade.
- Inclusão de conceitos e eixos editoriais para apoiar a organização da cobertura.
- Disponibilização do contexto oficial na configuração da API e no painel da cobertura.
- Injeção do contexto editorial nas instruções de análise, investigação de afirmações e consolidação de textos.
- Salvaguarda explícita para não forçar relações com o tema, não antecipar conclusões e preservar a independência editorial.
- Preenchimento automático dos dados gerais do evento nos novos relatórios e nos campos ainda vazios de relatórios existentes.

### 0.18.0 — controle global de tokens e consolidação em lotes
- Coordenador global compartilhado por análise de transcrição, análise de anotações, extração, checagem e consolidação.
- Estimativa conservadora de tokens, reserva de consumo em janela móvel de 60 segundos e limite de segurança configurável.
- Fila serial para impedir chamadas concorrentes de módulos diferentes disputarem a mesma cota TPM.
- Retentativas configuráveis para erros 429, respeitando esperas informadas pela API, inclusive acima de um minuto.
- Divisão adaptativa de blocos de análise quando a resposta vem truncada, com JSON incompleto ou quando o pacote excede o orçamento estimado.
- Consolidação hierárquica em pacotes menores, preservando todas as transcrições, argumentos, anotações, afirmações e evidências recebidas.
- Remoção dos antigos limites fixos de quantidade de registros na consolidação e no relatório geral.
- Checkpoints por bloco no SQLite e retomada de análises interrompidas após reiniciar o aplicativo.
- Correção da extração de afirmações de anotações, que referenciava uma variável inexistente.
- Configuração do limitador documentada em .env.example.
- Correção do endpoint público de configuração para anunciar a mesma versão da aplicação.
### 0.17.0 — análise integral, classificação argumentativa e resiliência da investigação
- Análise de transcrições em blocos sequenciais com índices globais, evitando limitar a leitura aos primeiros 500 segmentos ou a um único trecho inicial.
- Consolidação de resumos, argumentos, afirmações, perguntas e pontos editoriais produzidos em cada bloco.
- Geração automática do rascunho editorial da seção ao concluir o processamento em segundo plano, com atualização da interface quando o trabalho termina.
- Inclusão dos estados das afirmações e das evidências na geração do texto, sem tratar snippets de busca como citações.
- Classificação dos argumentos em Válido, Inválido, Opinião, Fraco e Forte, acompanhada de justificativa.
- Separação explícita entre validade lógica, força argumentativa e veracidade das premissas.
- Extração ampliada de afirmações para evitar descartar alegações numéricas, legais, institucionais e científicas.
- Redução do contexto enviado à Groq durante a checagem, priorizando até quatro páginas originais e trechos limitados para reduzir consumo de tokens.
- Serialização das avaliações Groq e espera automática em respostas de limite 429, respeitando o intervalo informado pelo serviço.
- Preservação das páginas recuperadas na biblioteca mesmo quando a avaliação da IA falha, mantendo a afirmação como Não verificada.
- Remoção de snippets de busca usados como se fossem citações: somente trechos literais encontrados na página são exibidos como excertos.
- Exibição da classificação dos argumentos na aba de análise e na área de afirmações e argumentos.
- Identificação da situação factual da afirmação separada da relação de cada fonte com ela.
- Reprocessamento automático, na abertura do aplicativo, de transcrições antigas que ainda não usam o novo esquema de análise.
- Alinhamento das versões da API, do frontend e da interface para 0.18.0.

### 0.16.0 — painel de cobertura e navegação editorial
- Redesenho do Painel com indicadores da sessão, etapas do fluxo e atalhos contextuais.
- Exibição de contagens de áudios, transcrições, análises, afirmações, evidências e perguntas.
- Exibição de informações editoriais da sessão e do estado das integrações.
- Organização da navegação em grupos: Sessão; Análise e apuração; Edição e registros; Etapa final.
- Manutenção de todos os módulos existentes, sem remoção de abas.
- Posicionamento de Perguntas para a comitiva como última etapa do fluxo.
- Restrição das perguntas geradas a temas substantivos do debate, evitando questões sobre participantes fictícios, simulações, origem dos áudios e funcionamento do aplicativo.
- Atualização dos indicadores do Painel ao retornar de outros módulos.

---

O SISTA Press está em desenvolvimento. As funcionalidades descritas como planejadas ou em evolução representam requisitos e direção do produto, não garantias de implementação. A qualidade da apuração depende da revisão das fontes, do contexto e das transcrições por uma pessoa responsável.
