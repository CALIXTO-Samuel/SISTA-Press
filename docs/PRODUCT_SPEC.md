# Especificação do produto — SISTA Press

## Objetivo
Ferramenta pessoal para apoiar a cobertura jornalística do SISTA IV, desde a captação de áudio até a organização de informações e preparação de relatórios.

## Navegação
1. Painel
2. Sessões
3. Áudio
4. Transcrição literal
5. Análise da IA
6. Checagem de fatos
7. Fontes
8. Informações do relatório
9. Exportações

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
Campos estruturados: título, evento, data, local, horários, comissão/tribunal, tipo de sessão, tema, pauta, contexto, objetivo, participantes/delegações, principais acontecimentos, perguntas, respostas, decisões, cronologia, observações do jornalista, resumo assistido por IA, fontes utilizadas, autoria e estado editorial. Salvamento automático e edição manual.

## Fluxo de áudio
- Seleção explícita do microfone.
- Teste de nível antes da gravação.
- Gravação contínua do original em arquivo local.
- Segmentação para envio de trechos à API de transcrição.
- Reenvio controlado em caso de falha, sem interromper a gravação original.
- Transcrição progressiva com timestamps e estados provisórios/finais.
- Análise acionada após trechos estabilizarem, com atualização quando a transcrição for corrigida.
- Importação de gravação já existente.

A documentação atual da API Groq deve ser conferida durante a implementação. Não presumir suporte a streaming contínuo de áudio se o endpoint escolhido aceitar somente arquivos. Nesse caso, usar segmentos curtos com envio periódico e exibir claramente o atraso.

## Privacidade e integridade
- Obter autorização da organização e informar participantes conforme as regras aplicáveis.
- Chave Groq somente no backend.
- Informar que o áudio enviado à API sai do computador.
- Preservar áudio original e trilha de auditoria.
- Não inventar falantes, fontes, citações, datas ou fatos.
- Diferenciar dados observados, declarações, inferências e opiniões.
- Toda classificação automática permanece sujeita a revisão humana.

## Fora do primeiro protótipo
- Identificação biométrica de falantes.
- Publicação automática de matérias.
- Veredito automático sem evidências.
- Aplicativo móvel nativo.
- Sincronização em nuvem sem decisão explícita de privacidade.
