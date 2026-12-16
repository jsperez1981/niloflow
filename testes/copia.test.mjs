import test from 'node:test';
import assert from 'node:assert/strict';
import { juntar, ler, montar } from '../app/copia.mjs';

const item = (id, versao, em, o = {}) => ({ id, titulo: `${id}${versao}`, estado: 'aberto', versao, criado_em: 1, alterado_em: em, responsavel: 'voce', categoria: null, data: null, hora: null, duracao_min: null, recorrencia: null, falta: [], opcoes: {}, ...o });
const lado = (...l) => { // [id, [em, titulo?]...]
  const versoes = l.flatMap(([id, ...vs]) => vs.map(([em, o], i) => ({ id, versao: i + 1, em, por: 'você', resumo: 'r', item: item(id, i + 1, em, o) })));
  return { versoes, itens: l.map(([id, ...vs]) => versoes.filter((v) => v.id === id).at(-1).item), apagados: [] };
};
const volta = (l) => ler(montar(l, 99));
const depois = (aqui, r) => { const ids = new Set(r.gravar.map((g) => g.item.id)); return { itens: [...aqui.itens.filter((x) => !ids.has(x.id)), ...r.gravar.map((g) => g.item)], versoes: [...aqui.versoes.filter((v) => !ids.has(v.id)), ...r.gravar.flatMap((g) => g.versoes)], apagados: [...aqui.apagados, ...r.apagados] }; };
const conta = ({ novos, atualizados, guardados, iguais, barrados }) => [novos, atualizados, guardados, iguais, barrados];

test('em aparelho vazio, volta tudo igual', () => {
  const a = lado(['a', [1], [2]], ['b', [3]]), r = juntar({ itens: [], versoes: [], apagados: [] }, volta(a));
  assert.deepEqual(conta(r), [2, 0, 0, 0, 0]);
  assert.deepEqual(r.gravar.map((g) => g.item), a.itens);
  assert.deepEqual(r.gravar.flatMap((g) => g.versoes), a.versoes);
});
test('relógio atrasado não troca a ordem das versões em aparelho vazio', () => { const a = lado(['a', [9], [2]]), r = juntar({ itens: [], versoes: [], apagados: [] }, volta(a)); assert.deepEqual([r.gravar[0].item, r.gravar[0].versoes], [a.itens[0], a.versoes]); });
test('importar a mesma cópia não muda nada', () => { const a = lado(['a', [1], [2, { recorrencia: { tipo: 'semanal', dias: [1] } }]]); assert.deepEqual(conta(juntar(a, volta(a))), [0, 0, 0, 1, 0]); });
test('diferença só dentro da repetição ou da etapa é percebida', () => {
  const a = lado(['a', [1, { recorrencia: { tipo: 'semanal', dias: [1] }, etapas: [{ id: 'e', texto: 't', feita: false }] }]]), b = lado(['a', [1, { recorrencia: { tipo: 'semanal', dias: [2] }, etapas: [{ id: 'e', texto: 't', feita: false }] }]]), c = lado(['a', [1, { recorrencia: { tipo: 'semanal', dias: [1] }, etapas: [{ id: 'e', texto: 't', feita: true }] }]]);
  assert.equal(juntar(a, volta(b)).iguais, 0);
  assert.equal(juntar(a, volta(c)).iguais, 0);
});
test('cópia velha não passa por cima do mais novo', () => {
  const velha = volta(lado(['a', [1]])), aqui = lado(['a', [1], [5, { titulo: 'novo' }]]);
  assert.deepEqual(conta(juntar(aqui, velha)), [0, 0, 0, 1, 0]);
});
test('mudou dos dois lados: vale a mais recente, a outra fica nas versões, e repetir não muda mais nada', () => {
  const aqui = lado(['a', [1, { titulo: 'base' }], [5, { titulo: 'iphone' }]]), c = volta(lado(['a', [1, { titulo: 'base' }], [8, { titulo: 'copia' }]]));
  const r = juntar(aqui, c);
  assert.deepEqual(conta(r), [0, 1, 0, 0, 0]);
  assert.equal(r.gravar[0].item.titulo, 'copia');
  assert.deepEqual(r.gravar[0].versoes.map((v) => [v.versao, v.item.versao, v.item.titulo]), [[1, 1, 'base'], [2, 2, 'iphone'], [3, 3, 'copia']]);
  assert.deepEqual(conta(juntar(depois(aqui, r), c)), [0, 0, 0, 1, 0]);
  const inverso = juntar(lado(['a', [1, { titulo: 'base' }], [8, { titulo: 'copia' }]]), volta(aqui));
  assert.deepEqual(conta(inverso), [0, 0, 1, 0, 0]);
  assert.equal(inverso.gravar[0].item.titulo, 'copia');
});
test('apagado definitivamente não volta', () => {
  const c = volta(lado(['a', [1]], ['b', [1]]));
  const r = juntar({ itens: [], versoes: [], apagados: [{ id: 'a', em: 3 }] }, c);
  assert.deepEqual(conta(r), [1, 0, 0, 0, 1]);
});
test('recusa arquivo errado, com defeito ou de versão mais nova', () => {
  const bom = JSON.parse(montar(lado(['a', [1]]), 9)), com = (f) => { const c = structuredClone(bom); f(c); return JSON.stringify(c); };
  assert.throws(() => ler('oi'), /não é uma cópia/);
  assert.throws(() => ler('{"a":1}'), /não é uma cópia/);
  assert.throws(() => ler('null'), /não é uma cópia/);
  assert.throws(() => ler(com((c) => { c.formato = 2; })), /mais nova/);
  for (const f of [(c) => { c.itens[0].data = '2026-02-30'; }, (c) => { c.itens[0].hora = '25:00'; }, (c) => { c.itens[0].id = 'a/../b'; }, (c) => { c.itens[0].prioridade = 'toString'; }, (c) => { c.itens[0].titulo = { a: 1 }; }, (c) => { c.itens.push(c.itens[0]); }, (c) => { c.itens[0].estado = 'concluido'; }, (c) => { c.versoes[0].item.recorrencia = { tipo: 'x' }; }, (c) => { c.itens[0].etapas = [null]; }, (c) => { c.apagados = [1]; }, (c) => { c.itens[0].opcoes = { hora: [{}] }; }]) assert.throws(() => ler(com(f)), /defeito/, f.toString());
});
