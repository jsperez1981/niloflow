import test from 'node:test';
import assert from 'node:assert/strict';
import { base, cabeNoApp, externos, EVENTO, idEvento, lerEvento, planejar, vaiParaAgenda, valeAgenda } from '../app/agenda.mjs';
import { entender } from '../app/entender.mjs';
import { conflitos, pendencias, pergunta, planoDoDia } from '../app/regras.mjs';

const H = '2026-12-16', U = (n) => `0000000${n}-aaaa-4bbb-8ccc-dddddddddddd`;
const x = (n, o = {}) => ({ id: U(n), titulo: `i${n}`, tipo: 'compromisso', estado: 'aberto', agenda: 'pessoal', data: '2026-12-20', hora: '10:00', duracao_min: 60, falta: [], ...o });
const ev = (i, o = {}) => { const e = { id: idEvento(i), cal: i.agenda, item: i.id, titulo: i.titulo, data: i.data, hora: i.hora, duracao_min: i.duracao_min, ...o }; return { base: base(i), ...e }; };
const plano = (itens, eventos, apagados = []) => { const p = planejar({ itens, eventos, apagados, hoje: H }); return [p.gravar.length, p.apagar.length, p.avisos.map((a) => a.tipo).join() + 'aceita'.repeat(p.aceitar.length), p.procurar.length]; };

test('só vai o que está completo e de hoje em diante', () => {
  const sim = [x(1), x(1, { agenda: 'family' }), x(1, { data: H })], nao = [x(1, { tipo: 'tarefa' }), x(1, { agenda: null }), x(1, { agenda: 'nenhuma' }), x(1, { duracao_min: null }), x(1, { falta: ['agenda'] }), x(1, { data: '2026-12-15' }), x(1, { estado: 'concluido' }), x(1, { duvidas: [{}] }), x(1, { agenda: 'toString' })];
  assert.ok(sim.every((i) => vaiParaAgenda(i, H)) && !nao.some((i) => vaiParaAgenda(i, H)));
});
test('quem mudou decide o que acontece', () => {
  const a = x(1), novo = { ...a, hora: '11:00' };
  assert.deepEqual(plano([a], []), [0, 0, '', 1]); // não achou: procura antes de criar
  assert.deepEqual(plano([a], [ev(a)]), [0, 0, '', 0]); // igual
  assert.deepEqual(plano([novo], [ev(a)]), [1, 0, '', 0]); // mudou no app
  assert.deepEqual(plano([a], [ev(a, { hora: '15:00' })]), [0, 0, 'aceita', 0]); // mudou só no Google: acompanha
  assert.deepEqual(plano([a], [ev(a, { hora: '15:00', duracao_min: 3000 })]), [0, 0, 'mudou', 0]); // não cabe no app: pergunta
  assert.deepEqual(plano([novo], [ev(a, { hora: '15:00' })]), [0, 0, 'mudou', 0]); // nos dois
  assert.deepEqual(plano([novo], [ev(a, { hora: '11:00' })]), [1, 0, '', 0]); // nos dois, igual: só acerta a marca
  assert.deepEqual(plano([a], [ev(a, { titulo: 'outro nome' })]), [0, 0, 'aceita', 0]);
  assert.deepEqual(plano([a], [ev(a, { hora: null, duracao_min: null })]), [0, 0, 'aceita', 0]); // virou dia inteiro
  assert.deepEqual(plano([{ ...a, hora: null, duracao_min: null }], [ev(a, { hora: null, duracao_min: null })]), [0, 0, '', 0]); // e depois de aceito, fica
});
test('tira da agenda só o que é do app e que você tirou', () => {
  const a = x(1);
  for (const o of [{ estado: 'excluido' }, { agenda: 'nenhuma' }, { tipo: 'tarefa' }, { data: null }]) assert.equal(plano([{ ...a, ...o }], [ev(a)])[1], 1, JSON.stringify(o));
  assert.equal(plano([{ ...a, estado: 'concluido' }], [ev(a)])[1], 0); // feito continua
  assert.equal(plano([], [ev(a)])[1], 0); // desconhecido: não mexe
  assert.equal(plano([], [ev(a)], [{ id: a.id }])[1], 1); // apagado definitivamente
  assert.deepEqual(plano([{ ...a, agenda: 'family' }], [ev(a)]), [0, 1, '', 1]); // trocou de agenda
  assert.deepEqual(plano([], [{ id: 'evento_da_pessoa', cal: 'pessoal', item: a.id, titulo: 't', data: H, hora: null }], [{ id: a.id }]), [0, 0, '', 0]);
});
test('o que se repete: a vez feita fica, a desfeita sai', () => {
  const a = x(1, { recorrencia: { tipo: 'semanal' } }), b = { ...a, data: '2026-12-27', agenda_vez: 1 };
  assert.deepEqual(plano([b], [ev(a)]), [0, 0, '', 1]);
  assert.notEqual(idEvento(a), idEvento(b));
  assert.deepEqual(plano([a], [ev(a), ev(b)]), [0, 1, '', 0]);
});
test('código do evento é aceito pelo Google', () => { for (const i of [x(1), x(1, { agenda_vez: 12 }), x(1, { id: 'id_Estranho-Z' })]) assert.match(idEvento(i), EVENTO); assert.ok(!base(x(1, { titulo: 'Segredo' })).includes('Segredo')); });
test('leitura do Google no horário de São Paulo', () => {
  const e = lerEvento({ id: 'a', titulo: 't', de: '2026-12-21T01:30:00Z', ate: '2026-12-21T03:00:00Z' }, 'family');
  assert.deepEqual([e.data, e.hora, e.duracao_min], ['2026-12-20', '22:30', 90]);
  const d = lerEvento({ id: 'b', dia: '2026-12-15', ateDia: '2026-12-18' }, 'pessoal');
  assert.deepEqual([d.data, d.hora, d.titulo], ['2026-12-15', null, 'Sem título']);
  const p = planoDoDia(externos([e, d, lerEvento({ id: 'c', titulo: 'acabou', dia: '2026-12-15', ateDia: H }, 'pessoal')]), H);
  assert.deepEqual(p.map((i) => i.titulo), ['Sem título']);
});
test('evento do Google bate com compromisso, mas não com outro evento nem quando está livre', () => {
  const e = (id, o = {}) => lerEvento({ id, titulo: id, de: '2026-12-20T10:30:00-03:00', ate: '2026-12-20T11:00:00-03:00', ...o }, 'family'), ext = externos([e('a'), e('b'), e('c', { livre: true })]);
  assert.equal(conflitos([x(1), ...ext]).length, 2);
  assert.equal(pendencias([x(1)], H, ext).length, 2);
  assert.equal(conflitos(ext).length, 0);
});
test('aceitar o da agenda', () => {
  const m = valeAgenda(x(1), { titulo: 'n', data: '2026-12-21', hora: null, duracao_min: null });
  assert.deepEqual([m.titulo, m.data, m.hora, m.falta.includes('duracao')], ['n', '2026-12-21', null, false]);
  assert.ok(!cabeNoApp({ duracao_min: 3000 }));
});
test('frases: Family pergunta, surpresa não, repetição com hora vira compromisso', () => {
  const l = (f) => entender(f, H, '08:00');
  const a = l('Reunião da escola segunda às 18h, dura uma hora');
  assert.deepEqual([a.agenda, a.falta], [null, ['agenda']]);
  assert.equal(pergunta({ ...a, id: 'a' }, H).campo, 'agenda');
  assert.equal(l('Jantar surpresa para minha esposa sexta às 20h por 2 horas').agenda, 'pessoal');
  assert.deepEqual(l('Dentista amanhã às 10h, meia hora').agenda, 'pessoal');
  assert.equal(l('Comprar presente para filha dia 20').agenda, null);
  const v = l('Aula de violão toda segunda às 18h');
  assert.deepEqual([v.tipo, v.data, v.falta], ['compromisso', '2026-12-21', ['duracao']]);
  assert.equal(l('Regar as plantas todo dia às 10').tipo, 'tarefa');
});
