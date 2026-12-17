// Regras sem tela e sem banco: conflito, plano do dia, pendências e números.
import { dataCurta, diaSemana, duracaoTexto, hoje as hojeSP, minutos, ms, proxima, SEMANA, somar } from './tempo.mjs';
import { simples } from './entender.mjs';

export const PRIORIDADES = { critica: 'Crítica', alta: 'Alta', media: 'Média', baixa: 'Baixa' };
export const TIPOS = { compromisso: 'Compromisso', tarefa: 'Tarefa', lembrete: 'Lembrete', ideia: 'Ideia', projeto: 'Projeto' };
export const REPETE = { diaria: 'Todo dia', semanal: 'Toda semana', mensal: 'Todo mês', trimestral: 'A cada 3 meses', anual: 'Todo ano' };
export const QUEM = { voce: 'Você', outra: 'Outra pessoa', app: 'O app', externo: 'Resposta de fora' };
export const ANDAMENTO = { fazer: 'A fazer', fazendo: 'Fazendo', esperando: 'Esperando resposta' };
// Sem escolha sua, o que está com outra pessoa ou depende de fora já entra em "Esperando resposta".
export const andamento = (x) => x.andamento || (x.responsavel === 'outra' || x.responsavel === 'externo' ? 'esperando' : 'fazer');
export const AGENDAS = { pessoal: 'Pessoal', family: 'Family', nenhuma: 'Não enviar' };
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
    if (a.externo && b.externo) continue; // os dois só existem no Google: não é com o app
    const c = chaveConflito(a, b);
    if (!(a.aceitos || []).includes(c) && !(b.aceitos || []).includes(c)) pares.push([a, b]);
  }
  return pares;
}

export function planoDoDia(itens, hoje) {
  const doDia = itens.filter((x) => (x.data === hoje || (x.ate && x.data <= hoje && hoje < x.ate)) && (x.estado === 'aberto' || x.estado === 'concluido'));
  const com = doDia.filter((x) => x.hora).sort((a, b) => minutos(a.hora) - minutos(b.hora) || peso(a) - peso(b));
  const sem = doDia.filter((x) => !x.hora).sort((a, b) => (a.estado === 'concluido') - (b.estado === 'concluido') || peso(a) - peso(b));
  return [...com, ...sem];
}

const botaoDia = (d, h) => (d === h ? 'Hoje' : d === somar(h, 1) ? 'Amanhã' : `${SEMANA[diaSemana(d)].slice(0, 3)}, ${Number(d.slice(8))}/${d.slice(5, 7)}`);
export function pergunta(x, hoje) {
  const f = x.falta || [], op = x.opcoes || {}, d = x.duvidas?.[0];
  if (d) return { campo: 'duvida', texto: `${NOMES[d.campo]} mudou aqui e no Drive. Qual vale?`, opcoes: [[mostrar(d.campo, d.aqui, hoje), 'aqui'], [mostrar(d.campo, d.la, hoje), 'la']] };
  if (x.dividir?.length > 1) return { campo: 'dividir', texto: `Separar em ${x.dividir.length} itens?`, lista: x.dividir, opcoes: [['Separar', 'sim'], ['Deixar junto', 'nao']] };
  if (f.includes('data')) return { campo: 'data', texto: 'Qual é o dia?', opcoes: (op.data || [hoje, somar(hoje, 1)]).map((d) => [botaoDia(d, hoje), d]), outro: 'date' };
  if (f.includes('hora')) return { campo: 'hora', texto: 'Qual é o horário?', opcoes: (op.hora || []).map((h) => [h, h]), outro: 'time' };
  if (f.includes('virada')) return { campo: 'virada', texto: `0:00 do dia ${Number(x.data.slice(8))} é a virada do dia ${Number(somar(x.data, -1).slice(8))}. Qual você quis dizer?`, opcoes: [[`Virada do ${Number(somar(x.data, -1).slice(8))}`, 'inicio'], [`Fim do dia ${Number(x.data.slice(8))}`, 'fim']] };
  if (f.includes('duracao')) return { campo: 'duracao', texto: 'Quanto tempo dura?', opcoes: [['30 min', 30], ['1 h', 60], ['2 h', 120]], outro: 'number' };
  if (f.includes('repeticao')) return { campo: 'repeticao', texto: 'De quanto em quanto tempo repete?', opcoes: [['Todo mês', 'mensal'], ['3 meses', 'trimestral'], ['Todo ano', 'anual'], ['Não repete', '']] };
  if (f.includes('dias')) return { campo: 'dias', texto: 'Em quais dias da semana?', opcoes: SEMANA.map((s, i) => [s.slice(0, 3), i]), varios: true };
  if (f.includes('inicio')) return { campo: 'inicio', texto: 'Quando começa?', opcoes: [['Hoje', hoje], ['Amanhã', somar(hoje, 1)]], outro: 'date' };
  if (f.includes('agenda')) return { campo: 'agenda', texto: 'Vai para o Family? Quem está nele vai ver.', opcoes: [['Family', 'family'], ['Só na minha', 'pessoal']] };
  return null;
}

// Aplica uma resposta e devolve só os campos que mudaram.
export function responder(x, campo, valor, hoje) {
  if (campo === 'duvida') {
    const [d, ...resto] = x.duvidas, v = d[valor], m = { [d.campo]: v, duvidas: resto.length ? resto : null };
    if (d.campo === 'estado') m.concluido_em = v === 'concluido' ? Date.now() : null;
    return { ...m, falta: faltaDepois({ ...x, ...m }, x) };
  }
  if (campo === 'dividir') return { dividir: null };
  const falta = (x.falta || []).filter((f) => f !== campo), opcoes = { ...x.opcoes };
  delete opcoes[campo];
  const m = { falta, opcoes };
  if (campo === 'data') m.data = valor;
  if (campo === 'hora') m.hora = valor;
  if (campo === 'agenda') m.agenda = valor;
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
    agenda: x.tipo === 'compromisso' && !x.agenda,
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
export function pendencias(itens, hoje, agenda = []) {
  const l = [];
  for (const [a, b] of conflitos([...itens, ...agenda])) l.push({ tipo: 'conflito', a, b, titulo: `${a.titulo} e ${b.titulo} se sobrepõem`, quem: `Com você, ${curto(b.data, hoje)} às ${b.hora}` });
  for (const x of abertos(itens)) {
    const p = pergunta(x, hoje);
    if (p) l.push({ tipo: 'pergunta', x, titulo: x.titulo, quem: `Com você. ${p.texto}` });
    else if (x.data && x.data < hoje) l.push({ tipo: 'atraso', x, titulo: x.titulo, quem: `Com você, era para ${curto(x.data, hoje)}` });
    else if (andamento(x) === 'esperando') l.push({ tipo: 'espera', x, titulo: x.titulo, quem: x.responsavel === 'externo' ? 'Aguardando resposta de fora' : x.responsavel === 'outra' ? 'Com outra pessoa' : 'Esperando resposta' });
  }
  return l;
}

export const GRUPOS = {
  proximos: ['Próximos', 'Nos próximos 7 dias', (x, h) => x.estado === 'aberto' && x.data > h && x.data <= somar(h, 7)],
  provisionados: ['Provisionados', 'Depois de 7 dias', (x, h) => x.estado === 'aberto' && x.data > somar(h, 7)],
  recorrentes: ['Recorrentes', 'O que se repete', (x) => x.estado === 'aberto' && !!x.recorrencia],
  provisorios: ['Provisórios', 'Aguardando categoria', (x) => x.estado === 'aberto' && !x.categoria],
  excluidos: ['Excluídos', 'Fora das telas, dá para recuperar', (x) => x.estado === 'excluido'],
};
export function doGrupo(itens, g, hoje) {
  const f = GRUPOS[g][2];
  return itens.filter((x) => f(x, hoje)).sort(porData);
}
export const porData = (a, b) => (a.data || '9').localeCompare(b.data || '9') || (a.hora || '99').localeCompare(b.hora || '99') || peso(a) - peso(b);

const NOMES = { titulo: 'Título', tipo: 'Tipo', data: 'Data', hora: 'Horário', duracao_min: 'Duração', prioridade: 'Prioridade', categoria: 'Categoria', responsavel: 'Responsável', recorrencia: 'Repetição', valor: 'Valor', prazo: 'Prazo', andamento: 'Andamento', depende_de: 'Depende de', estado: 'Situação', agenda: 'Agenda' };
function mostrar(campo, v, hoje) {
  if (v === null || v === undefined || v === '' || v === false) return 'Vazio';
  const ver = { data: () => dataCurta(v, hoje), duracao_min: () => duracaoTexto(v), prioridade: () => PRIORIDADES[v], tipo: () => TIPOS[v], responsavel: () => QUEM[v], recorrencia: () => repeteTexto(v), valor: () => dinheiro(v), prazo: () => 'Sim', andamento: () => ANDAMENTO[v], depende_de: () => 'Outro item', agenda: () => AGENDAS[v], estado: () => ({ aberto: 'A fazer', concluido: 'Concluído', excluido: 'Excluído' })[v] };
  return ver[campo] ? ver[campo]() : String(v);
}
// Diz em português o que mudou entre duas versões.
export function oQueMudou(a, b, hoje) {
  const l = Object.keys(NOMES).filter((k) => k !== 'estado' && JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)).map((k) => { const t = mostrar(k, b[k], hoje); return `${NOMES[k]}: ${t === 'Vazio' ? 'removido' : k === 'titulo' || k === 'categoria' || k === 'valor' ? t : t.toLowerCase()}`; });
  return l.length ? l.join(', ') : a.duvidas?.length && !b.duvidas?.length ? 'Dúvida respondida' : 'Sem mudança nos dados';
}

// Quadro: categorias com a quantidade de itens abertos. null = aguardando categoria.
export function categorias(itens) {
  const m = new Map();
  for (const x of abertos(itens)) m.set(x.categoria || null, (m.get(x.categoria || null) || 0) + 1);
  return [...m].sort(([a], [b]) => (a === null) - (b === null) || a.localeCompare(b, 'pt-BR'));
}
export const colunas = (itens, categoria) => Object.keys(ANDAMENTO).map((k) => [k, abertos(itens).filter((x) => (x.categoria || null) === categoria && andamento(x) === k).sort(porData)]);

// Só conta enquanto o outro item ainda está a fazer.
export const trava = (x, itens) => (x.depende_de ? itens.find((i) => i.id === x.depende_de && i.estado === 'aberto') || null : null);
// Não deixa A depender de B se B já depende de A, mesmo passando por outros.
export function podeDepender(x, itens) {
  const m = new Map(itens.map((i) => [i.id, i]));
  return abertos(itens).filter((i) => {
    for (let p = i, n = 0; p && n <= itens.length; p = m.get(p.depende_de), n++) if (p.id === x.id) return false;
    return true;
  }).sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
}

// Histórico: semanas de segunda a domingo que cobrem os últimos 60 dias, da mais antiga para a atual.
export const segunda = (d) => somar(d, -((diaSemana(d) + 6) % 7));
export function historico(itens, hoje) {
  const inicio = somar(hoje, -60), feitos = [], arquivo = new Map();
  for (const x of itens) {
    if (x.estado === 'aberto') continue;
    const quando = x.estado === 'concluido' ? x.concluido_em : x.alterado_em, d = hojeSP(quando);
    if (x.estado === 'concluido' && d >= inicio) feitos.push({ x, d, quando });
    else { const k = d.slice(0, 7); if (!arquivo.has(k)) arquivo.set(k, []); arquivo.get(k).push({ x, d, quando }); }
  }
  const nova = (a, b) => b.quando - a.quando, semanas = [];
  feitos.sort(nova);
  for (let s = segunda(inicio); s <= hoje; s = somar(s, 7)) semanas.push({ de: s, ate: somar(s, 6) < hoje ? somar(s, 6) : hoje, itens: feitos.filter((f) => segunda(f.d) === s) });
  return { total: feitos.length, semanas, arquivo: [...arquivo].sort(([a], [b]) => b.localeCompare(a)).map(([mes, l]) => ({ mes, itens: l.sort(nova) })) };
}

// Busca sem acento e por várias palavras: todas precisam aparecer, em qualquer campo.
export function buscar(itens, texto) {
  const palavras = simples(texto).split(/[^a-z0-9]+/).filter(Boolean);
  if (!palavras.length) return null;
  const achados = itens.filter((x) => { const t = simples([x.titulo, x.categoria, x.frase, ...(x.juntas || []), ...(x.etapas || []).map((e) => e.texto)].filter(Boolean).join(' | ')); return palavras.every((p) => t.includes(p)); });
  return { palavras, ativos: achados.filter((x) => x.estado === 'aberto').sort(porData), passados: achados.filter((x) => x.estado !== 'aberto').sort((a, b) => b.alterado_em - a.alterado_em) };
}
// Corta o texto em pedaços [trecho, destacado].
export function destacar(texto, palavras) {
  const t = simples(texto), marca = new Array(t.length).fill(false);
  for (const p of palavras) for (let i = t.indexOf(p); i >= 0; i = t.indexOf(p, i + 1)) marca.fill(true, i, i + p.length);
  const l = [];
  for (let i = 0, j; i < t.length; i = j) { for (j = i + 1; j < t.length && marca[j] === marca[i]; j++); l.push([texto.slice(i, j), marca[i]]); }
  return l;
}
