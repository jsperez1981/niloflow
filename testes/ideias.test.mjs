import test from 'node:test';
import assert from 'node:assert/strict';
import { compararCom, conferirComparar, conferirOrganizacao, notasDe, organizacaoDe, OUTRAS, podeEntrar, prepararOrganizar, visiveis } from '../app/ideias.mjs';

const N = ['viajar de trem no interior', 'ver pousada com piscina', 'ir em julho, não ir no feriado'];
const org = (grupos, mais = {}) => conferirOrganizacao({ grupos, ...mais }, { titulo: 'viajar de trem', notas: N });
const g = (titulo, ...linhas) => ({ titulo, linhas: linhas.map(([texto, ...notas]) => ({ texto, notas })) });
const bom = [g('Transporte', ['Viajar de trem no interior', 1]), g('Hospedagem', ['pousada com piscina', 2]), g('Quando', ['em julho', 3], ['não ir no feriado', 3])];
const it = (id, m = {}) => ({ id, titulo: id, estado: 'aberto', criado_em: 1, alterado_em: 1, ...m });

test('aceita a organização com origem e tudo presente', () => {
  const r = org(bom, { titulo: 'viagem de trem', resumo: 'Viajar de trem em julho.' });
  assert.equal(r.grupos.length, 3); assert.equal(r.grupos[1].linhas[0].texto, 'Pousada com piscina'); assert.equal(r.resumo, 'Viajar de trem em julho.');
});
test('anotação esquecida volta com as suas palavras', () => {
  const r = org(bom.slice(0, 2)); assert.deepEqual(r.grupos.at(-1), { titulo: OUTRAS, linhas: [{ texto: 'Ir em julho, não ir no feriado', notas: [3] }] });
});
test('"não" perdido e mês trocado não passam', () => {
  for (const l of [[['julho, ir no feriado', 3]], [['ir em agosto, não no feriado', 3]]]) { const r = org([bom[0], bom[1], g('Quando', ...l)]); assert.equal(r.grupos.at(-1).linhas[0].texto, 'Ir em julho, não ir no feriado'); }
});
test('linha inventada, sem origem ou com número novo sai', () => {
  const r = org([...bom, g('Custos', ['Gastar 3000 com o trem', 1], ['Contratar agência de turismo', 2], ['trem', 9], ['trem'])]);
  assert.ok(!r.grupos.some((x) => x.titulo === 'Custos'));
});
test('resumo e nome inventados são ignorados', () => { const r = org(bom, { resumo: 'Comprar passagem aérea para Paris', titulo: 'Férias inesquecíveis 2027' }); assert.equal(r.resumo, null); assert.equal(r.titulo, null); });
test('recusa quando quase tudo se perde ou o formato quebra', () => { assert.equal(org([g('A', ['trem no interior viajar', 1])]), null); assert.equal(org([]), null); assert.equal(conferirOrganizacao('oi', { titulo: '', notas: N }), null); });
test('contradição precisa de duas anotações', () => { const r = org(bom, { duvidas: [{ texto: 'viajar de trem ou pousada', notas: [1, 2] }, { texto: 'trem', notas: [1] }] }); assert.equal(r.duvidas.length, 1); });
test('conferir duas vezes dá o mesmo resultado', () => { const r = org(bom.slice(0, 2)); assert.deepEqual(conferirOrganizacao(r, { titulo: 'viajar de trem', notas: N }), r); });
test('nomes e valores saem e voltam', () => {
  const p = prepararOrganizar({ titulo: 'Festa da Júlia', notas: [{ id: 'a', texto: 'festa da Júlia no sítio' }, { id: 'b', texto: 'bolo até R$ 200,00 com renata' }], pessoas: ['Renata'] });
  assert.doesNotMatch(JSON.stringify(p.envio), /Júlia|enata|200/);
  const r = p.ler({ grupos: [{ titulo: 'Festa', linhas: [{ texto: p.envio.notas[0], notas: [1] }, { texto: p.envio.notas[1], notas: [2] }] }], duvidas: [] });
  assert.equal(r.organizado.grupos[0].linhas[1].texto, 'Bolo até R$ 200,00 com renata'); assert.deepEqual(r.organizado.grupos[0].linhas[1].notas, ['b']);
});
test('comparar: só número da lista, e só o que pode entrar', () => {
  assert.equal(conferirComparar('{"numero":2}', 2), 2); for (const x of ['{"numero":3}', '{"numero":"1"}', '{"numero":null}', 'oi']) assert.equal(conferirComparar(x, 2), null);
  const i = it('viagem', { tipo: 'ideia' }), r = { partes: [], tipo: 'tarefa' };
  assert.deepEqual(compararCom(it('n'), r, [i, it('t', { tipo: 'tarefa' })]), [i]);
  for (const m of [{ data: '2026-12-20' }, { tipo: 'compromisso' }, { etapas: [{}] }, { recorrencia: {} }]) assert.equal(podeEntrar(it('n', m)), false);
  assert.deepEqual(compararCom(it('n'), { ...r, partes: ['a', 'b'] }, [i]), []);
});
test('a juntada some das telas, e volta se a ideia sumir', () => {
  const l = [it('a', { tipo: 'ideia' }), it('b', { estado: 'excluido', junto_de: 'a', criado_em: 2 }), it('c', { estado: 'excluido' }), it('o', { estado: 'excluido', organiza: 'a', organizado: { notas: ['a'], grupos: [], duvidas: [] } })];
  assert.deepEqual(visiveis(l).map((x) => x.id), ['a', 'c']); assert.deepEqual(visiveis(l)[0].juntas, ['b']); assert.deepEqual(notasDe('a', l).map((x) => x.id), ['a', 'b']); assert.equal(organizacaoDe('a', l).novas, 1);
  assert.deepEqual(visiveis(l.slice(1)).map((x) => x.id), ['b', 'c']);
});
