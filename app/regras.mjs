// Regras sem tela e sem banco: conflito, plano do dia, pendências e números.
import { dataCurta, diaSemana, duracaoTexto, hoje as hojeSP, minutos, ms, proxima, SEMANA, somar } from './tempo.mjs';

export const PRIORIDADES = { critica: 'Crítica', alta: 'Alta', media: 'Média', baixa: 'Baixa' };
export const TIPOS = { compromisso: 'Compromisso', tarefa: 'Tarefa', lembrete: 'Lembrete', ideia: 'Ideia', projeto: 'Projeto' };
export const REPETE = { diaria: 'Todo dia', semanal: 'Toda semana', mensal: 'Todo mês', trimestral: 'A cada 3 meses', anual: 'Todo ano' };
export const QUEM = { voce: 'Você', outra: 'Outra pessoa', app: 'O app', externo: 'Resposta de fora' };
const PESO = { critica: 0, alta: 1, media: 2, baixa: 3 };
const peso = (x) => PESO[x.prioridade] ?? 4;

export const repeteTexto = (r) => (!r ? 'Não' : r.tipo === 'semanal' && r.dias?.length ? `Toda ${new Intl.ListFormat('pt-BR').format(r.dias.map((d) => SEMANA[d]))}` : r.tipo === 'mensal' && r.dia ? `Todo dia ${r.dia}` : REPETE[r.tipo]);
export const dinheiro = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const abertos = (l) => l.filter((x) => x.estado === 'aberto');

// Horário às voltas com a meia-noite é comparado em minutos corridos.
// O "pode manter os dois" vale para estes horários. Se um deles mudar, o app avisa de novo.
export const chaveConflito = (a, b) => [a, b].map((x) => [x.id, x.data, x.hora, x.duracao_min].join('|')).sort().join(' x ');
const faixa = (x) => { const a = ms(x.data) / 6e4 + minutos(x.hora); return [a, a + x.duracao_min]; };
export function conflitos(itens) {
  const l = abertos(itens).filter((x) => x.data && x.hora && x.duracao_min).map((x) => ({ x, f: faixa(x) })).sort((a, b) => a.f[0] - b.f[0]);
  const pares = [];
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && l[j].f[0] < l[i].f[1]; j++) {
    const a = l[i].x, b = l[j].x;
    const c = chaveConflito(a, b);
    if (!(a.aceitos || []).includes(c) && !(b.aceitos || []).includes(c)) pares.push([a, b]);
  }
  return pares;
}

export function planoDoDia(itens, hoje) {
  const doDia = itens.filter((x) => x.data === hoje && (x.estado === 'aberto' || x.estado === 'concluido'));
  const com = doDia.filter((x) => x.hora).sort((a, b) => minutos(a.hora) - minutos(b.hora) || peso(a) - peso(b));
  const sem = doDia.filter((x) => !x.hora).sort((a, b) => (a.estado === 'concluido') - (b.estado === 'concluido') || peso(a) - peso(b));
  return [...com, ...sem];
}

const botaoDia = (d, h) => (d === h ? 'Hoje' : d === somar(h, 1) ? 'Amanhã' : `${SEMANA[diaSemana(d)].slice(0, 3)}, ${Number(d.slice(8))}/${d.slice(5, 7)}`);
export function pergunta(x, hoje) {
  const f = x.falta || [], op = x.opcoes || {};
  if (f.includes('data')) return { campo: 'data', texto: 'Qual é o dia?', opcoes: (op.data || [hoje, somar(hoje, 1)]).map((d) => [botaoDia(d, hoje), d]), outro: 'date' };
  if (f.includes('hora')) return { campo: 'hora', texto: 'Qual é o horário?', opcoes: (op.hora || []).map((h) => [h, h]), outro: 'time' };
  if (f.includes('virada')) return { campo: 'virada', texto: `0:00 do dia ${Number(x.data.slice(8))} é a virada do dia ${Number(somar(x.data, -1).slice(8))}. Qual você quis dizer?`, opcoes: [[`Virada do ${Number(somar(x.data, -1).slice(8))}`, 'inicio'], [`Fim do dia ${Number(x.data.slice(8))}`, 'fim']] };
  if (f.includes('duracao')) return { campo: 'duracao', texto: 'Quanto tempo dura?', opcoes: [['30 min', 30], ['1 h', 60], ['2 h', 120]], outro: 'number' };
  if (f.includes('repeticao')) return { campo: 'repeticao', texto: 'De quanto em quanto tempo repete?', opcoes: [['Todo mês', 'mensal'], ['3 meses', 'trimestral'], ['Todo ano', 'anual'], ['Não repete', '']] };
  if (f.includes('dias')) return { campo: 'dias', texto: 'Em quais dias da semana?', opcoes: SEMANA.map((s, i) => [s.slice(0, 3), i]), varios: true };
  if (f.includes('inicio')) return { campo: 'inicio', texto: 'Quando começa?', opcoes: [['Hoje', hoje], ['Amanhã', somar(hoje, 1)]], outro: 'date' };
  return null;
}

// Aplica uma resposta e devolve só os campos que mudaram.
export function responder(x, campo, valor, hoje) {
  const falta = (x.falta || []).filter((f) => f !== campo), opcoes = { ...x.opcoes };
  delete opcoes[campo];
  const m = { falta, opcoes };
  if (campo === 'data') m.data = valor;
  if (campo === 'hora') m.hora = valor;
  if (campo === 'duracao') m.duracao_min = Number(valor);
  if (campo === 'virada' && valor === 'fim') m.hora = '23:59';
  if (campo === 'repeticao') { m.recorrencia = valor ? { tipo: valor } : null; if (valor && !x.data) m.falta = [...falta, 'inicio']; else if (valor === 'mensal') m.recorrencia.dia = Number(x.data.slice(8)); }
  if (campo === 'inicio') { m.data = valor; if (x.recorrencia?.tipo === 'mensal') m.recorrencia = { ...x.recorrencia, dia: Number(valor.slice(8)) }; }
  if (campo === 'dias') {
    const dias = [...valor].sort();
    m.recorrencia = { ...x.recorrencia, dias };
    m.data = dias.includes(diaSemana(hoje)) ? hoje : proxima(hoje, m.recorrencia);
  }
  return m;
}

// Depois de editar à mão: o que foi preenchido deixa de ser pergunta, o que ficou faltando vira.
export function faltaDepois(x, antes) {
  const semDias = x.recorrencia?.tipo === 'semanal' && !x.recorrencia.dias?.length;
  const ainda = {
    data: !x.data && !x.recorrencia, hora: !x.hora, inicio: !x.data && !!x.recorrencia && !semDias, dias: !x.data && semDias,
    duracao: x.tipo === 'compromisso' && !x.duracao_min, repeticao: !x.recorrencia,
    virada: x.hora === '00:00' && x.hora === antes.hora && x.data === antes.data,
  };
  const f = new Set((antes.falta || []).filter((k) => ainda[k]));
  if (x.tipo === 'compromisso' && !x.data && !x.recorrencia) f.add('data');
  if (x.tipo === 'compromisso' && x.hora && !x.duracao_min) f.add('duracao');
  if (ainda.inicio) f.add('inicio');
  if (ainda.dias) f.add('dias');
  return [...f];
}

const curto = (d, h) => dataCurta(d, h).toLowerCase();
export function pendencias(itens, hoje) {
  const l = [];
  for (const [a, b] of conflitos(itens)) l.push({ tipo: 'conflito', a, b, titulo: `${a.titulo} e ${b.titulo} se sobrepõem`, quem: `Com você, ${curto(b.data, hoje)} às ${b.hora}` });
  for (const x of abertos(itens)) {
    const p = pergunta(x, hoje);
    if (p) l.push({ tipo: 'pergunta', x, titulo: x.titulo, quem: `Com você. ${p.texto}` });
    else if (x.data && x.data < hoje) l.push({ tipo: 'atraso', x, titulo: x.titulo, quem: `Com você, era para ${curto(x.data, hoje)}` });
    else if (x.responsavel && x.responsavel !== 'voce') l.push({ tipo: 'espera', x, titulo: x.titulo, quem: x.responsavel === 'externo' ? 'Aguardando resposta de fora' : `Com ${QUEM[x.responsavel].toLowerCase()}` });
  }
  return l;
}

export const GRUPOS = {
  proximos: ['Próximos', 'Nos próximos 7 dias', (x, h) => x.estado === 'aberto' && x.data > h && x.data <= somar(h, 7)],
  provisionados: ['Provisionados', 'Depois de 7 dias', (x, h) => x.estado === 'aberto' && x.data > somar(h, 7)],
  recorrentes: ['Recorrentes', 'O que se repete', (x) => x.estado === 'aberto' && !!x.recorrencia],
  categorias: ['Categorias', 'Itens a fazer, por assunto', (x) => x.estado === 'aberto' && !!x.categoria],
  provisorios: ['Provisórios', 'Aguardando categoria', (x) => x.estado === 'aberto' && !x.categoria],
  concluidos: ['Concluídos', 'Nos últimos 60 dias', (x, h) => x.estado === 'concluido' && hojeSP(x.concluido_em) >= somar(h, -60)],
  excluidos: ['Excluídos', 'Fora das telas, dá para recuperar', (x) => x.estado === 'excluido'],
};
export function doGrupo(itens, g, hoje) {
  const f = GRUPOS[g][2];
  return itens.filter((x) => f(x, hoje)).sort((a, b) => (g === 'concluidos' ? b.concluido_em - a.concluido_em : (a.data || '9').localeCompare(b.data || '9') || (a.hora || '99').localeCompare(b.hora || '99') || peso(a) - peso(b)));
}

// Diz em português o que mudou entre duas versões.
export function oQueMudou(a, b, hoje) {
  const nome = { titulo: 'Título', tipo: 'Tipo', data: 'Data', hora: 'Horário', duracao_min: 'Duração', prioridade: 'Prioridade', categoria: 'Categoria', responsavel: 'Responsável', recorrencia: 'Repetição', valor: 'Valor', prazo: 'Prazo' };
  const ver = { data: (v) => dataCurta(v, hoje).toLowerCase(), duracao_min: duracaoTexto, prioridade: (v) => PRIORIDADES[v].toLowerCase(), tipo: (v) => TIPOS[v].toLowerCase(), responsavel: (v) => QUEM[v].toLowerCase(), recorrencia: (v) => repeteTexto(v).toLowerCase(), valor: dinheiro, prazo: () => 'sim' };
  const l = Object.keys(nome).filter((k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)).map((k) => { const v = b[k]; return v === null || v === undefined || v === '' || v === false ? `${nome[k]}: removido` : `${nome[k]}: ${(ver[k] || String)(v)}`; });
  return l.length ? l.join(', ') : 'Sem mudança nos dados';
}
