# Plano de testes

## Fundação
- [ ] Backend inicia e responde em /api/health.
- [ ] Frontend inicia e carrega sem erros.
- [ ] Frontend consegue consultar a API.
- [ ] Chave Groq ausente não impede abrir a aplicação.
- [ ] Chave Groq nunca aparece em respostas ou logs.

## Sessões, anotações e relatório
- [ ] Criar, editar e reabrir sessão.
- [ ] Salvar informações do relatório.
- [ ] Persistir após reiniciar o backend.
- [ ] Criar anotações de diferentes categorias e autores.
- [ ] Confirmar que o texto original permanece inalterado após a análise da IA.
- [ ] Testar análise com Groq configurada e salvamento sem Groq.
- [ ] Confirmar que a IA separa relatos, percepções e pontos a verificar.
- [ ] Confirmar que a IA não apresenta a análise como checagem factual.
- [ ] Validar campos e datas.

## Áudio e transcrição
- [ ] Selecionar microfone e testar nível.
- [ ] Gravar áudio contínuo localmente.
- [ ] Importar arquivo de áudio.
- [ ] Simular perda de internet sem perder a gravação.
- [ ] Verificar timestamps e idioma português.
- [ ] Distinguir trecho provisório de trecho final.

## Análise e checagem
- [ ] Manter transcrição literal imutável pela IA.
- [ ] Vincular análise ao trecho original.
- [ ] Classificar opinião separadamente.
- [ ] Exigir evidências e fontes para classificação factual.
- [ ] Não converter falta de evidência em contradita.
- [ ] Exibir fontes contrárias e favoráveis.
- [ ] Registrar alterações de classificação.

## Testes de uso
- [ ] Testar com áudios autorizados de diferentes distâncias e ruídos.
- [ ] Medir atraso da transcrição e análise no MacBook Air M2 com 8 GB.
- [ ] Medir uso de memória e CPU.
- [ ] Testar recuperação após fechamento inesperado.
