# Niloflow

App pessoal de organização para iPhone. Este repositório guarda somente código: nenhum dado pessoal, senha ou chave.

## Situação

Versão 0.4: registro por texto ou pelo ditado do teclado, plano do dia, pendências, visão geral, conflito de horário, versões e restauração. Tudo fica só no aparelho. Drive, agenda e IA entram nas próximas etapas. Até lá, use só textos fictícios.

## Pastas

- `app/`: o app. `entender.mjs` lê o texto, `regras.mjs` decide conflitos e pendências, `dados.mjs` grava, `ui.mjs` desenha as telas.
- `testes/`: `node --test testes/*.test.mjs`
- `api/` e `worker/`: testes das etapas do Google e da IA.

Ao mudar qualquer arquivo do app, troque também o nome do cache em `sw.js`.
