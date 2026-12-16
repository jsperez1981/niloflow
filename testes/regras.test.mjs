import test from 'node:test';
import assert from 'node:assert/strict';
import { andamento, buscar, categorias, colunas, destacar, historico, podeDepender, trava, chaveConflito, conflitos, faltaDepois, doGrupo, oQueMudou, pendencias, pergunta, planoDoDia, responder } from '../app/regras.mjs';

const H = '2026-12-16';
const x = (id, o = {}) => ({ id, titulo: id, estado: 'aberto', responsavel: 'voce', categoria: null, data: H, hora: null, duracao_min: null, prioridade: null, recorrencia: null, falta: [], opcoes: {}, ...o });

test('conflito só quando os horários se cruzam', () => {
  const a = x('a', { hora: '15:00', duracao_min: 60 }), b = x('b', { hora: '15:30', duracao_min: 60 }), c = x('c', { hora: '16:30', duracao_min: 30 }), s = x('s', { hora: '15:10' });
  assert.deepEqual(conflitos([c, b, a, s]).map((p) => p.map((i) => i.id)), [['a', 'b']]);
  assert.equal(conflitos([{ ...a, aceitos: [chaveConflito(a, b)] }, b]).length, 0);
  assert.equal(conflitos([{ ...a, aceitos: [chaveConflito(a, b)] }, { ...b, hora: '15:45' }]).length, 1);
  assert.equal(conflitos([{ ...a, estado: 'concluido' }, b]).length, 0);
});
test('conflito que atravessa a meia-noite', () => assert.equal(conflitos([x('a', { hora: '23:30', duracao_min: 120 }), x('b', { data: '2026-12-17', hora: '00:30', duracao_min: 30 })]).length, 1));
test('plano: horário primeiro, depois prioridade', () => {
  const l = [x('s1'), x('s2', { prioridade: 'alta' }), x('t', { hora: '18:00' }), x('m', { hora: '09:00' }), x('feito', { estado: 'concluido' }), x('excl', { estado: 'excluido' }), x('am', { data: '2026-12-17' })];
  assert.deepEqual(planoDoDia(l, H).map((i) => i.id), ['m', 't', 's2', 's1', 'feito']);
});
test('perguntas, uma por vez, até acabar', () => {
  let i = x('r', { data: null, falta: ['hora', 'data', 'duracao'], opcoes: { hora: ['03:00', '15:00'] } });
  const campos = [];
  for (const v of ['2026-12-18', '15:00', 60]) { const p = pergunta(i, H); campos.push(p.campo); i = { ...i, ...responder(i, p.campo, v, H) }; }
  assert.deepEqual(campos, ['data', 'hora', 'duracao']);
  assert.equal(pergunta(i, H), null);
  assert.deepEqual([i.data, i.hora, i.duracao_min], ['2026-12-18', '15:00', 60]);
});
test('virada, dias e início', () => {
  assert.equal(responder(x('v', { hora: '00:00', data: '2026-12-22', falta: ['virada'] }), 'virada', 'fim', H).hora, '23:59');
  assert.equal(responder(x('d', { data: null, recorrencia: { tipo: 'semanal', dias: [] }, falta: ['dias'] }), 'dias', [5, 1], H).data, '2026-12-18');
  assert.equal(responder(x('d', { data: null, recorrencia: { tipo: 'semanal', dias: [] }, falta: ['dias'] }), 'dias', [3], H).data, H);
});
test('pendências e grupos', () => {
  const l = [x('atras', { data: '2026-12-10' }), x('fora', { responsavel: 'externo', data: null }), x('prox', { data: '2026-12-23' }), x('longe', { data: '2026-12-24' }), x('ok', { estado: 'concluido', concluido_em: Date.parse('2026-12-01T12:00Z') }), x('velho', { estado: 'concluido', concluido_em: Date.parse('2026-10-01T12:00Z') })];
  assert.deepEqual(pendencias(l, H).map((p) => p.tipo), ['atraso', 'espera']);
  const n = Object.fromEntries(['proximos', 'provisionados', 'provisorios'].map((g) => [g, doGrupo(l, g, H).map((i) => i.id).join()]));
  assert.deepEqual(n, { proximos: 'prox', provisionados: 'longe', provisorios: 'atras,prox,longe,fora' });
});
test('resumo da mudança', () => assert.equal(oQueMudou(x('a', { hora: '14:00' }), x('a', { hora: '15:00', prioridade: 'alta' }), H), 'Horário: 15:00, Prioridade: alta'));
test('faltas depois de editar à mão', () => {
  const a = x('a', { tipo: 'compromisso', data: null, hora: '15:00', falta: ['data', 'duracao'] });
  assert.deepEqual(faltaDepois({ ...a, data: H, duracao_min: 60 }, a), []);
  assert.deepEqual(faltaDepois({ ...a, data: H }, a), ['duracao']);
  assert.deepEqual(faltaDepois({ ...a, tipo: 'tarefa', data: H }, a), []);
  assert.deepEqual(faltaDepois(x('t', { tipo: 'tarefa', data: null, recorrencia: { tipo: 'mensal' } }), x('t')), ['inicio']);
});
test('quadro: colunas, categorias e dependência', () => {
  const l = [x('a', { categoria: 'Casa', andamento: 'fazendo' }), x('b', { categoria: 'Casa', responsavel: 'externo' }), x('c', { depende_de: 'a' }), x('d', { categoria: 'Carro', depende_de: 'c' }), x('f', { categoria: 'Casa', estado: 'concluido' })];
  assert.deepEqual(categorias(l), [['Carro', 1], ['Casa', 2], [null, 1]]);
  assert.deepEqual(colunas(l, 'Casa').map(([k, v]) => k + v.map((i) => i.id)), ['fazer', 'fazendoa', 'esperandob']);
  assert.equal(andamento({ responsavel: 'externo', andamento: 'fazer' }), 'fazer');
  assert.deepEqual(podeDepender(l[0], l).map((i) => i.id), ['b']); // c e d já dependem de a
  assert.equal(trava(l[2], l).id, 'a');
  assert.equal(trava(l[2], [{ ...l[0], estado: 'concluido' }]), null);
});
test('histórico por semana e arquivo por mês', () => {
  const t = (d) => Date.parse(`${d}T15:00:00Z`), f = (id, d, o = {}) => x(id, { estado: 'concluido', concluido_em: t(d), alterado_em: t(d), ...o });
  const h = historico([f('hoje', H), f('dom', '2026-12-13'), f('seg', '2026-12-14'), f('limite', '2026-10-17'), f('velho', '2026-10-16'), f('exc', '2026-12-15', { estado: 'excluido' }), x('aberto')], H);
  assert.equal(h.total, 4);
  assert.deepEqual([h.semanas[0].de, h.semanas.at(-1).de, h.semanas.at(-1).ate, h.semanas.length], ['2026-10-12', '2026-12-14', H, 10]);
  assert.deepEqual(h.semanas.at(-1).itens.map((i) => i.x.id), ['hoje', 'seg']);
  assert.deepEqual(h.semanas.at(-2).itens.map((i) => i.x.id), ['dom']);
  assert.deepEqual(h.arquivo.map((a) => a.mes + a.itens.map((i) => i.x.id)), ['2026-12exc', '2026-10velho']);
});
test('busca sem acento, por várias palavras e no histórico', () => {
  const l = [x('Reunião da escola'), x('Comprar material', { frase: 'Comprar material para a Escóla' }), x('Matrícula da escola', { estado: 'concluido' }), x('Carro', { etapas: [{ texto: 'Levar à oficina' }] })];
  assert.deepEqual(buscar(l, 'escola').ativos.map((i) => i.id), ['Reunião da escola', 'Comprar material']);
  assert.deepEqual(buscar(l, 'ESCOLA matricula').passados.map((i) => i.id), ['Matrícula da escola']);
  assert.equal(buscar(l, 'oficina').ativos.length, 1);
  assert.equal(buscar(l, '  .* '), null);
  assert.deepEqual(destacar('Ação na ação 😀', ['acao']), [['Ação', true], [' na ', false], ['ação', true], [' 😀', false]]);
});
