# Niloflow

App pessoal de organização para iPhone. Este repositório guarda somente código: nenhum dado pessoal, senha ou chave.

## Situação

Versão 0.5: registro por texto ou pelo ditado do teclado, plano do dia, pendências, visão geral, conflito de horário, versões e restauração, quadro, etapas, busca, histórico e cópia em arquivo. Tudo fica só no aparelho. Drive, agenda e IA entram nas próximas etapas. Até lá, use só textos fictícios.

## Pastas

- `app/`: o app. `entender.mjs` lê o texto, `regras.mjs` decide conflitos e pendências, `dados.mjs` grava, `copia.mjs` exporta e importa, `ui.mjs` e `consultas.mjs` desenham as telas, `pecas.mjs` tem as peças comuns.
- `testes/`: `node --test testes/*.test.mjs`
- `api/` e `worker/`: testes das etapas do Google e da IA.

Ao mudar qualquer arquivo do app, troque também o nome do cache em `sw.js`.
