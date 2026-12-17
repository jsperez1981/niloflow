# Niloflow

App pessoal de organização para iPhone. Este repositório guarda somente código: nenhum dado pessoal, senha ou chave.

## Situação

Versão 0.10: registro por texto ou pelo ditado do teclado, plano do dia, pendências, visão geral, conflito de horário, versões e restauração, quadro, etapas, busca, histórico e cópia em arquivo. Os registros ficam no aparelho e na pasta Niloflow do Drive do dono, com 7 cópias diárias. Compromissos vão para a agenda do Google, e o Family só com confirmação. A IA (Gemma, na Cloudflare) sugere categoria e separa pedidos, sempre sem receber nomes. Até lá, use só textos fictícios.

## Pastas

- `app/`: o app. `entender.mjs` lê o texto, `regras.mjs` decide conflitos e pendências, `dados.mjs` grava, `copia.mjs` exporta e importa, `ui.mjs` e `consultas.mjs` desenham as telas, `pecas.mjs` tem as peças comuns, `nuvem.mjs` conversa com o Drive, `juncao.mjs` junta iPhone e Drive, `agenda.mjs` compara com a agenda, `ia.mjs` pede e confere a IA, `ideias.mjs` junta e organiza anotações, `privacidade.mjs` esconde nomes.
- `testes/`: `node --test testes/*.test.mjs`
- `api/`: o que roda na Cloudflare. Serve o app e faz a ligação com o Google. `montar.mjs` junta os arquivos do app na hora de publicar.
- `worker/`: teste da IA.

Ao mudar qualquer arquivo do app, troque também o nome do cache em `sw.js`.
