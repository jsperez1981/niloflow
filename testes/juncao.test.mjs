import test from 'node:test';
import assert from 'node:assert/strict';
import { juntarDrive, mesclar, reunir, separar, voltar } from '../app/juncao.mjs';
import { lerParte, ler, montar } from '../app/copia.mjs';
import { pergunta, responder } from '../app/regras.mjs';

const item = (id, versao, em, o = {}) => ({ id, titulo: id, tipo: 'tarefa', estado: 'aberto', versao, criado_em: 1, alterado_em: em, responsavel: 'voce', categoria: null, data: null, hora: null, duracao_min: null, prioridade: null, recorrencia: null, valor: null, prazo: false, falta: [], opcoes: {}, ...o });
const lado = (...l) => { // cada item: [id, [em, mudança], ...], mudanças somam
  const versoes = l.flatMap(([id, ...vs]) => { let o = {}; return vs.map(([em, m], i) => { o = { ...o, ...m }; return { id, versao: i + 1, em, por: 'você', resumo: 'r', item: item(id, i + 1, em, o) }; }); });
  return { versoes, itens: l.map(([id]) => versoes.filter((v) => v.id === id).at(-1).item), apagados: [] };
};
const rede = (l) => reunir([...separar(l).values()].map(lerParte)); // ida e volta pelo Drive
const aplicar = (aqui, r) => { const t = new Set([...r.gravar.map((g) => g.item.id), ...(r.apagar || [])]); return { itens: [...aqui.itens.filter((x) => !t.has(x.id)), ...r.gravar.map((g) => g.item)], versoes: [...aqui.versoes.filter((v) => !t.has(v.id)), ...r.gravar.flatMap((g) => g.versoes)], apagados: [...new Map([...aqui.apagados, ...r.apagados].map((a) => [a.id, a])).values()] }; };
const conteudo = (l) => [...separar(l)].sort();
const vazio = { itens: [], versoes: [], apagados: [] };

test('iPhone vazio recebe tudo, e juntar de novo não muda nada', () => {
  const a = lado(['a', [1], [2, { data: '2026-12-20' }]], ['b', [3, { estado: 'concluido', concluido_em: Date.parse('2025-12-31T23:00Z') }]]);
  const r = juntarDrive(vazio, rede(a)), b = aplicar(vazio, r);
  assert.deepEqual(conteudo(b), conteudo(a));
  assert.equal(juntarDrive(b, rede(a)).gravar.length, 0);
  assert.deepEqual([...separar(a).keys()].sort(), ['abertos-versoes.json', 'abertos.json', 'concluidos-2025.json']);
});
test('só um lado andou: segue ele, sem versão a mais', () => {
  const antes = lado(['a', [1]]), depois = lado(['a', [1], [5, { hora: '10:00' }]]);
  assert.equal(juntarDrive(depois, rede(antes)).gravar.length, 0);
  const r = juntarDrive(antes, rede(depois));
  assert.deepEqual([r.gravar[0].item.hora, r.gravar[0].versoes.length], ['10:00', 2]);
});
test('campos diferentes dos dois lados se somam sem perguntar', () => {
  const aqui = lado(['a', [1, { hora: '10:00' }], [5, { hora: '15:00' }]]), la = lado(['a', [1, { hora: '10:00' }], [4, { prioridade: 'alta' }]]);
  const r = juntarDrive(aqui, rede(la), 9), x = r.gravar[0].item;
  assert.deepEqual([x.hora, x.prioridade, x.duvidas, r.duvidas, x.versao], ['15:00', 'alta', undefined, 0, 4]);
  const b = aplicar(aqui, r);
  assert.equal(juntarDrive(b, rede(la)).gravar.length, 0);
  const outro = juntarDrive(la, rede(b)); // o segundo aparelho chega no mesmo lugar, sem criar outra versão
  assert.deepEqual(conteudo(aplicar(la, outro)), conteudo(b));
});
test('mesmo campo dos dois lados: pergunta, e a resposta vale', () => {
  const aqui = lado(['a', [1, { hora: '10:00' }], [5, { hora: '15:00' }]]), la = lado(['a', [1, { hora: '10:00' }], [6, { hora: '16:00' }]]);
  const r = juntarDrive(aqui, rede(la), 9), x = r.gravar[0].item, p = pergunta(x, '2026-12-16');
  assert.equal(x.hora, '15:00');
  assert.deepEqual([p.campo, p.texto, p.opcoes], ['duvida', 'Horário mudou aqui e no Drive. Qual vale?', [['15:00', 'aqui'], ['16:00', 'la']]]);
  const m = responder(x, 'duvida', 'la', '2026-12-16');
  assert.deepEqual([m.hora, m.duvidas], ['16:00', null]);
  assert.equal(lerParte(separar(aplicar(aqui, r)).get('abertos.json')).itens[0].duvidas.length, 1);
  ler(montar(aplicar(aqui, r)));
});
test('concluído aqui e editado lá: não some nem desfaz', () => {
  const aqui = lado(['a', [1], [5, { estado: 'concluido', concluido_em: 5 }]]), la = lado(['a', [1], [6, { titulo: 'novo' }]]), x = juntarDrive(aqui, rede(la), 9).gravar[0].item;
  assert.deepEqual([x.estado, x.titulo, x.concluido_em, x.duvidas], ['concluido', 'novo', 5, undefined]);
  const b = juntarDrive(lado(['a', [1, { estado: 'concluido', concluido_em: 1 }], [5, { estado: 'aberto', concluido_em: null }]]), rede(lado(['a', [1, { estado: 'concluido', concluido_em: 1 }], [6, { estado: 'excluido' }]])), 9).gravar[0].item;
  assert.deepEqual([b.estado, b.duvidas.map((d) => d.campo)], ['aberto', ['estado']]);
});
test('etapas: marcada, incluída e tirada, cada uma no seu lado', () => {
  const e = (id, feita = false) => ({ id, texto: id, feita }), m = mesclar({ etapas: [e('1'), e('2'), e('3')] }, item('a', 2, 5, { etapas: [e('1', true), e('2'), e('3'), e('4')] }), item('a', 2, 6, { etapas: [e('1'), e('3'), e('5')] }));
  assert.deepEqual(m.etapas, [e('1', true), e('3'), e('4'), e('5')]);
});
test('apagado definitivamente some dos dois lados e não volta', () => {
  const a = lado(['a', [1]], ['b', [1]]), la = { ...lado(['b', [1]]), apagados: [{ id: 'a', em: 5 }] };
  assert.deepEqual(juntarDrive(a, rede(la)).apagar, ['a']);
  const r = juntarDrive({ ...lado(['b', [1]]), apagados: [{ id: 'a', em: 5, limpar: true }] }, rede(a));
  assert.deepEqual([r.gravar.length, r.apagar.length], [0, 0]);
});
test('item no meio da mudança de arquivo: vale o mais novo', () => {
  const p = reunir([lado(['a', [1]]), lado(['a', [1], [7, { estado: 'concluido', concluido_em: 7 }]])]);
  assert.deepEqual([p.itens.length, p.itens[0].estado, p.versoes.length], [1, 'concluido', 2]);
});
test('500 juntadas ao acaso entre dois aparelhos sempre terminam iguais', () => {
  let s = 7; const rnd = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n); };
  for (let k = 0; k < 500; k++) {
    let t = 10, n = 3;
    const L = [structuredClone(lado(['a', [1]], ['b', [2]]))]; L.push(structuredClone(L[0]));
    const mudar = (l) => {
      if (rnd(8) === 0) { const id = `n${n++}`, x = item(id, 1, ++t); l.itens.push(x); l.versoes.push({ id, versao: 1, em: t, por: 'você', resumo: 'r', item: x }); return; }
      if (!l.itens.length) return;
      const i = rnd(l.itens.length), x = l.itens[i];
      if (rnd(15) === 0) { l.itens.splice(i, 1); l.versoes = l.versoes.filter((v) => v.id !== x.id); l.apagados.push({ id: x.id, em: ++t }); return; }
      const m = [{ hora: `1${rnd(9)}:00` }, { data: `2026-12-2${rnd(9)}` }, { titulo: `t${rnd(5)}` }, x.estado === 'aberto' ? { estado: 'concluido', concluido_em: t + 1 } : { estado: 'aberto', concluido_em: null }, { prioridade: ['alta', 'baixa', null][rnd(3)] }][rnd(5)];
      const y = { ...x, ...m, versao: x.versao + 1, alterado_em: ++t }; l.itens[i] = y; l.versoes.push({ id: x.id, versao: y.versao, em: t, por: 'você', resumo: 'r', item: y });
    };
    let nuvem = rede(L[0]);
    const sincronizar = (i) => { L[i] = aplicar(L[i], juntarDrive(L[i], nuvem, ++t)); nuvem = rede(L[i]); };
    for (let j = 0; j < 12; j++) { mudar(L[rnd(2)]); if (rnd(3) === 0) sincronizar(rnd(2)); }
    sincronizar(0); sincronizar(1); sincronizar(0); sincronizar(1);
    assert.deepEqual(conteudo(L[0]), conteudo(L[1]), `rodada ${k}`);
    for (const x of L[0].itens) assert.equal(L[0].versoes.filter((v) => v.id === x.id).length, x.versao);
  }
});
test('voltar para a cópia: desfaz mudanças, traz de volta, mantém o que veio depois', () => {
  const copia = rede(lado(['a', [1, { hora: '10:00' }]], ['b', [1]], ['z', [1]], ['i', [1]])), aqui = { ...lado(['a', [1, { hora: '10:00' }], [5, { hora: '12:00' }], [6, { estado: 'excluido' }]], ['novo', [7]], ['i', [1]]), apagados: [{ id: 'z', em: 8 }] };
  const r = voltar(aqui, copia, '15/12', 9);
  assert.deepEqual([r.voltam, r.novos, r.iguais, r.barrados, r.ficam], [1, 1, 1, 1, 1]);
  const a = r.gravar.find((g) => g.item.id === 'a');
  assert.deepEqual([a.item.hora, a.item.estado, a.item.versao, a.versoes.length, a.versoes.at(-1).resumo], ['10:00', 'aberto', 4, 4, 'Voltou para a cópia de 15/12']);
});
test('parte com defeito é recusada; vazia é aceita', () => {
  assert.deepEqual(lerParte(''), vazio);
  for (const t of ['{', '{}', '{"app":"niloflow","formato":1,"itens":[{}],"versoes":[],"apagados":[]}']) assert.throws(() => lerParte(t), /defeito/);
  assert.throws(() => lerParte('{"app":"niloflow","formato":2}'), /mais nova/);
});
