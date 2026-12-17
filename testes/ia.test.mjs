import test from 'node:test';
import assert from 'node:assert/strict';
import { aplicarIA, conferirRegistro, conferirRegras, daIA, parecidos, pedidoRegistro, preparar, sugestoes, textoRegra } from '../app/ia.mjs';
import { esconder } from '../app/privacidade.mjs';
import { entender } from '../app/entender.mjs';

const esc = (t, p = [], c = []) => esconder([t], p, c).textos[0];
test('esconde nomes, valores e contatos, e põe de volta', () => {
  assert.equal(esc('Comprar presente para Júlia'), 'Comprar presente para Pessoa 1');
  assert.equal(esc('ligar para renata e RENATA de novo', ['Renata']), 'ligar para Pessoa 1 e Pessoa 1 de novo');
  assert.equal(esc('Almoço com Ana Souza e João'), 'Almoço com Pessoa 1 Pessoa 2 e Pessoa 3');
  assert.equal(esc('Pagar R$ 1.250,00 para o Marcos, 300 reais de sinal'), 'Pagar Valor 1 para o Pessoa 1, Valor 2 de sinal');
  assert.equal(esc('Ligar 11 98765-4321 ou a@b.com.br'), 'Ligar Número 1 ou Contato 1');
  assert.equal(esc('CPF 12345678900'), 'CPF Número 1');
  assert.equal(esc('Reunião Segunda no Family, antes do Natal, dia 22/12/2026 às 15:30'), 'Reunião Segunda no Family, antes do Natal, dia 22/12/2026 às 15:30');
  assert.equal(esc('Revisão do Carro', [], ['Carro']), 'Revisão do Carro');
  assert.equal(esc('Renatinha comprou', ['Renata']), 'Renatinha comprou');
  const { textos, mostrar } = esconder(['Falar com Bia, Léo e Caio sobre R$ 50'], []);
  assert.equal(mostrar(textos[0]), 'Falar com Bia, Léo e Caio sobre R$ 50');
  const l = Array.from({ length: 12 }, (_, i) => `N${'abcdefghijkl'[i]}x`), e = esconder([`com ${l.join(' ')}`]);
  assert.equal(mostrar && e.mostrar(e.textos[0]), `com ${l.join(' ')}`);
});
test('o pedido sai sem nomes e a resposta volta com eles', () => {
  const p = preparar({ frase: 'comprar pão e ligar para Júlia', categorias: ['Casa', 'Escola da Júlia'], assuntos: [], regras: [], pessoas: ['Júlia'] }), m = JSON.stringify(pedidoRegistro(p.envio));
  assert.ok(!/j[uú]lia/i.test(m));
  assert.deepEqual(p.ler('```json\n{"partes":["comprar pão","ligar para Pessoa 1"],"tipo":"tarefa","categoria":"Escola da Pessoa 1"}\n```'), { partes: ['comprar pão', 'ligar para Júlia'], tipo: 'tarefa', categoria: 'Escola da Júlia', assunto: null });
});
test('recusa o que a IA inventou, perdeu ou repetiu', () => {
  const c = (j, frase = 'comprar pão e pagar o cartão amanhã', categorias = ['Casa']) => conferirRegistro(JSON.stringify(j), { frase, categorias });
  assert.equal(c({ partes: ['comprar pão', 'pagar o cartão amanhã'] }).partes.length, 2);
  for (const partes of [['comprar pão', 'pagar o cartão hoje'], ['comprar pão', 'pagar o cartão'], ['comprar pão amanhã', 'pagar o cartão amanhã'], ['comprar pão e pagar o cartão amanhã'], 'x', [1, 2], ['comprar', 'pão e pagar o cartão amanhã']]) assert.deepEqual(c({ partes }).partes, [], JSON.stringify(partes));
  assert.deepEqual(c({ tipo: 'compromisso', categoria: 'Trabalho', assunto: 'compras' }), { partes: [], tipo: null, categoria: null, assunto: 'Compras' });
  assert.equal(c({ categoria: 'CASA', assunto: 'x' }).categoria, 'Casa');
  for (const r of ['', 'não sei', '[]', null, '{"a"']) assert.equal(conferirRegistro(r, { frase: 'a' }), null);
});
test('não troca o que você definiu', () => {
  const r = { partes: [], tipo: 'projeto', categoria: 'Casa', assunto: null };
  assert.deepEqual([aplicarIA({ tipo: 'tarefa', categoria: 'Carro' }, r).tipo, aplicarIA({ tipo: 'tarefa', categoria: 'Carro' }, r).categoria], [undefined, undefined]);
  assert.equal(aplicarIA({ categoria: null, fixos: ['categoria'] }, r).categoria, undefined);
  const m = aplicarIA({ tipo: null, categoria: null, estado: 'aberto' }, r);
  assert.ok(daIA(m, 'categoria') && !daIA({ ...m, categoria: 'Carro' }, 'categoria') && !daIA({ ...m, fixos: ['categoria'] }, 'categoria'));
});
test('categoria nova só com 3 itens, sem as recusadas', () => {
  const l = ['Escola', 'escola', 'Escola', 'Casa', 'Casa'].map((assunto) => ({ estado: 'aberto', categoria: null, assunto }));
  assert.deepEqual(sugestoes(l).map((s) => [s.nome, s.itens.length]), [['Escola', 3]]);
  assert.equal(sugestoes(l, ['escola']).length, 0);
  assert.equal(sugestoes(l.map((x, i) => (i ? x : { ...x, estado: 'concluido' }))).length, 0);
});
test('cancelar acha o item parecido, e nunca vira compromisso', () => {
  const l = ['Reunião da escola', 'Reunião', 'Dentista', 'Comprar pão'].map((titulo, i) => ({ id: String(i), titulo, estado: 'aberto' })), t = (f) => parecidos(f, l).map((x) => x.titulo);
  assert.deepEqual(t('Cancelar a reunião da escola'), ['Reunião da escola']);
  assert.deepEqual(t('Desmarcar o dentista de amanhã'), ['Dentista']);
  assert.deepEqual(t('cancela a reunião'), ['Reunião da escola', 'Reunião']);
  assert.deepEqual(t('Cancelar a assinatura da TV'), []);
  assert.deepEqual(t('Comprar pão'), []);
  const e = entender('Cancelar a reunião da escola amanhã às 10h', '2026-12-16', '08:00');
  assert.deepEqual([e.tipo, e.agenda, e.falta], ['tarefa', null, []]);
});
test('regras: só válidas, sem nomes, no máximo 3 e sem repetir', () => {
  const c = { categorias: ['Casa'], regras: ['Quando fala de gato: categoria Casa'] };
  const l = conferirRegras(JSON.stringify({ regras: [{ quando: 'fala de gato', campo: 'categoria', valor: 'Casa' }, { quando: 'fala de Pessoa 1', campo: 'categoria', valor: 'Casa' }, { quando: 'fala de obra.', campo: 'tipo', valor: 'projeto' }, { quando: 'x', campo: 'data', valor: '1' }, { quando: 'y', campo: 'categoria', valor: 'Nova' }] }), c);
  assert.deepEqual(l.map(textoRegra), ['Quando fala de obra: tipo projeto']);
  assert.deepEqual(conferirRegras('lixo', c), []);
});
