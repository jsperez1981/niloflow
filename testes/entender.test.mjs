// node --test testes/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { CASES, TODAY } from '../worker/public/cases.mjs';
import { entender } from '../app/entender.mjs';
import { proxima, somarMeses } from '../app/tempo.mjs';

const ler = (f, h = TODAY, a = '14:00') => entender(f, h, a);
const REC = { dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6 };

test('as 71 frases: nenhuma data, hora, valor ou repetição errada sem aviso', () => {
  const ruins = [];
  CASES.forEach((k, i) => {
    if (k.itens.length > 1) return;
    const e = k.itens[0], g = ler(k.frase), n = `#${i + 1} ${k.frase}`;
    if (e.data !== null && g.data !== (e.data ?? null) && !g.falta.includes('data')) ruins.push(`${n}: data ${g.data}`);
    const h = e.horas ?? [];
    if (h.length < 2 && g.hora !== (h[0] ?? null) && !g.falta.includes('hora')) ruins.push(`${n}: hora ${g.hora}`);
    if (g.duracao_min !== (e.duracao_min ?? null)) ruins.push(`${n}: duração ${g.duracao_min}`);
    if (g.valor !== (e.valor ?? null)) ruins.push(`${n}: valor ${g.valor}`);
    if (g.prioridade !== (e.prioridade ?? null)) ruins.push(`${n}: prioridade ${g.prioridade}`);
    if ((g.recorrencia?.tipo ?? null) !== (e.recorrencia ?? null)) ruins.push(`${n}: repetição ${g.recorrencia?.tipo}`);
    if (e.dias_semana && String(g.recorrencia.dias) !== String(e.dias_semana.map((d) => REC[d]))) ruins.push(`${n}: dias`);
    for (const f of k.falta) if ((f !== 'hora' || /\d|às/.test(k.frase)) && ['data', 'hora', 'duracao', 'inicio', 'dias'].includes(f) && !g.falta.includes(f)) ruins.push(`${n}: não perguntou ${f} ${JSON.stringify(g)}`);
  });
  assert.deepEqual(ruins, []);
});

const casos = [
  ['Dentista dia 10 às 3h00 da tarde', { titulo: 'Dentista', data: '2027-01-10', hora: '15:00', tipo: 'compromisso' }],
  ['comprar pao amanha', { titulo: 'Comprar pao', data: '2026-12-17', tipo: 'tarefa' }],
  ['Dentista sexta, não, melhor quinta às 10', { titulo: 'Dentista', data: null, opcoes: { data: ['2026-12-17', '2026-12-18'] }, hora: '10:00' }],
  ['Consulta segunda, quer dizer, terça às 15h, meia hora', { titulo: 'Consulta', data: null, duracao_min: 30, hora: '15:00' }],
  ['Comprar as 3 caixas', { titulo: 'Comprar as 3 caixas', hora: null, data: null, tipo: null }],
  ['Comprar 2 pães e 3 leites', { titulo: 'Comprar 2 pães e 3 leites', hora: null, duracao_min: null, data: null }],
  ['Separar 300 reais para o material escolar até 15 de janeiro', { titulo: 'Separar 300 reais para o material escolar', valor: 300, prazo: true }],
  ['pagar o carro dia 22 no valor de R$ 1.250,00', { titulo: 'Pagar o carro', valor: 1250, data: '2026-12-22' }],
  ['Pagar 1.250 reais', { valor: 1250 }],
  ['Almoço com a família domingo, do meio-dia às duas', { titulo: 'Almoço com a família', hora: '12:00', duracao_min: 120 }],
  ['Reunião das 14h às 15h30 amanhã', { titulo: 'Reunião', hora: '14:00', duracao_min: 90 }],
  ['Reunião das duas às quatro da tarde amanhã', { hora: '14:00', duracao_min: 120 }],
  ['Festa das 22h à 1h da madrugada sábado', { hora: '22:00', duracao_min: 180 }],
  ['Jogo as 21 horas', { hora: '21:00', duracao_min: null, falta: ['data', 'duracao'] }],
  ['Treino às 20h por uma hora e meia hoje', { hora: '20:00', duracao_min: 90, data: '2026-12-16' }],
  ['Reunião às 3', { hora: null, opcoes: { hora: ['03:00', '15:00'] } }],
  ['Comprar o cartão ate dia 22 as 0:00', { data: '2026-12-22', hora: '00:00', falta: ['virada'], tipo: 'tarefa' }],
  ['Ideia: fazer uma horta na varanda', { titulo: 'Fazer uma horta na varanda', tipo: 'ideia' }],
  ['Urgente, mandar o documento hoje', { titulo: 'Mandar o documento', prioridade: 'critica', data: '2026-12-16' }],
  ['Trocar a vela a cada 6 meses', { recorrencia: null, falta: ['repeticao'] }],
  ['Buscar encomenda hoje às 20h30m, meia hora', { titulo: 'Buscar encomenda', hora: '20:30', duracao_min: 30 }],
  ['Buscar encomenda hoje às 20:30 m', { hora: '20:30' }],
  ['Buscar encomenda às 20h30min por meia hora hoje', { titulo: 'Buscar encomenda', hora: '20:30', duracao_min: 30 }],
  ['Buscar encomenda hoje às 20:30 meia hora', { titulo: 'Buscar encomenda', hora: '20:30', duracao_min: 30 }],
  ...['20h30 meia hora', '20h 30 meia hora', '20:30 meia-hora', '20 e 30 meia hora', '20h30 30 minutos', '20:30 por meia hora', '8 e meia da noite meia hora', 'oito e meia da noite meia hora', '20:30 durante 30 min'].map((h) => [`Buscar encomenda hoje às ${h}`, { titulo: 'Buscar encomenda', hora: '20:30', duracao_min: 30, falta: [] }]),
  ['Dentista amanhã às 15 uma hora', { titulo: 'Dentista', hora: '15:00', duracao_min: 60 }],
  ['Dentista amanhã às 15h 2 horas', { titulo: 'Dentista', hora: '15:00', duracao_min: 120 }],
  ['Dentista amanhã às 10 30 minutos', { titulo: 'Dentista', hora: '10:00', duracao_min: 30 }],
  ['Reunião amanhã das 9:15 às 10:45', { titulo: 'Reunião', hora: '09:15', duracao_min: 90 }],
  ['Consulta 22/12 às 9:30', { data: '2026-12-22', hora: '09:30', titulo: 'Consulta' }],
  ['Viagem 05/03/2027', { data: '2027-03-05' }],
  ['Entregar dia 30 de fevereiro', { data: null, falta: ['data'] }],
  ['amanhã', { titulo: 'Amanhã', data: '2026-12-17' }],
  ['Comprar vela 😀 amanhã', { titulo: 'Comprar vela 😀', data: '2026-12-17' }],
  ['Reunião sexta ou sábado', { data: null, falta: ['data'] }],
  ['Ligar ao meio-dia amanhã', { hora: '12:00' }],
  ['A segunda reunião do ano', { data: null }],
  ['Ver o filme 12 homens', { hora: null, data: null }],
  ['Tomar água todo dia às 10', { data: '2026-12-17', hora: '10:00', tipo: 'tarefa' }],
];
for (const [f, e] of casos) test(f, () => { const g = ler(f); for (const k in e) assert.deepEqual(g[k], e[k], `${k}: ${JSON.stringify(g)}`); });

test('virada de mês e de ano', () => {
  assert.equal(ler('conta dia 30', '2027-01-31').data, '2027-03-30');
  assert.equal(ler('reunião amanhã', '2027-12-31').data, '2028-01-01');
  assert.equal(somarMeses('2027-01-31', 1, 31), '2027-02-28');
  assert.equal(proxima('2027-02-28', { tipo: 'mensal', dia: 31 }), '2027-03-31');
  assert.equal(proxima('2026-12-17', { tipo: 'semanal', dias: [2, 4] }), '2026-12-22');
  assert.equal(proxima('2028-02-29', { tipo: 'anual' }), '2029-02-28');
});
