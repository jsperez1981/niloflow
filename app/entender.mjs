// Lê o registro sem IA. O que não está claro na frase fica vazio e vira pergunta.
import { DIA, MESES, SEMANA, agora as agoraSP, dataCurta, diaSemana, horaDe, iso, minutos, ms, somar, ultimoDia } from './tempo.mjs';

// Sem acento e minúsculo, com o mesmo número de letras, para as posições baterem com o texto original.
export const simples = (s) => Array.from(s, (c) => (c.length > 1 ? ' '.repeat(c.length) : c.normalize('NFD')[0].toLowerCase()[0])).join('');
const MES = MESES.map(simples), SEM = SEMANA.map(simples);
const NUM = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50 };
const nums = Object.keys(NUM).join('|'), meses = MES.join('|'), dias = SEM.join('|');
const valorDe = (s) => (/^\d+$/.test(s) ? Number(s) : NUM[s]);

// Texto de trabalho: o que já foi entendido vira #, sem mudar as posições.
class Leitura {
  constructor(texto) { this.t = simples(texto); this.trechos = []; }
  tirar(re, f, some = true) {
    this.t = this.t.replace(re, (...m) => {
      const pos = m[m.length - 2], tudo = m[0];
      if (f(...m) === false) return tudo;
      if (some) this.trechos.push([pos, pos + tudo.length]);
      return '#'.repeat(tudo.length);
    });
  }
}

function lerValor(l) {
  let v = null;
  const n = (s) => Number(s.replace(/\./g, '').replace(',', '.'));
  l.tirar(/,? ?(?:no )?valor de (?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?: reais)?/, (_, a) => { v = n(a.replace(/\.$/, '')); });
  if (v === null) l.tirar(/r\$ ?(\d[\d.]*(?:,\d{1,2})?)|\b(\d[\d.]*(?:,\d{1,2})?) reais\b/, (_, a, b) => { v = n((a || b).replace(/\.$/, '')); }, false);
  return v;
}

function lerRepeticao(l, hoje) {
  let r = null, data = null, estranha = false;
  l.tirar(new RegExp(`\\btodo (?:ano,? )?(?:no )?dia (\\d{1,2}) de (${meses})\\b(?: de todo ano)?|\\btodo ano,?(?: em| no dia| dia)? (\\d{1,2}) de (${meses})\\b`), (_, d1, m1, d2, m2) => { data = noMes(Number(d1 || d2), MES.indexOf(m1 || m2), hoje); r = { tipo: 'anual' }; });
  l.tirar(/\btodo (?:mes,? )?(?:no )?dia (\d{1,2})\b(?: de (?:todo|cada) mes)?/, (_, d) => { if (r) return false; data = proximoDia(Number(d), hoje); r = { tipo: 'mensal', dia: Number(d) }; });
  l.tirar(/\btodo mes\b|\bmensalmente\b|\btodos os meses\b/, () => { if (r) return false; r = { tipo: 'mensal' }; });
  l.tirar(new RegExp(`\\btod[ao]s?(?: as| os)? (?:${dias})s?(?:-feiras?)?(?:(?:,| e|, e) (?:${dias})s?(?:-feiras?)?)*`), (m) => { if (r) return false; r = { tipo: 'semanal', dias: SEM.map((s, i) => (m.includes(s) ? i : -1)).filter((i) => i >= 0) }; });
  l.tirar(new RegExp(`\\b(?:\\d|${nums}) vez(?:es)? (?:por|na) semana\\b|\\btoda semana\\b|\\bsemanalmente\\b|\\btodas as semanas\\b`), () => { if (r) return false; r = { tipo: 'semanal', dias: [] }; });
  l.tirar(/\btodo (?:santo )?dia\b(?! \d)|\btodos os dias\b|\bdiariamente\b|\bcada dia\b/, () => { if (r) return false; r = { tipo: 'diaria' }; });
  l.tirar(/\ba cada (?:3|tres) meses\b|\btrimestralmente\b|\bde (?:3|tres) em (?:3|tres) meses\b/, () => { if (r) return false; r = { tipo: 'trimestral' }; });
  l.tirar(/\btodo ano\b|\banualmente\b|\btodos os anos\b/, () => { if (r) return false; r = { tipo: 'anual' }; });
  if (!r && new RegExp(`\\ba cada (?:\\d+|${nums}) (?:dias|semanas|meses|anos)\\b|\\bquinzenal|\\bdia sim,? dia nao\\b`).test(l.t)) estranha = true;
  return { r, data, estranha };
}

const noMes = (d, m, h) => { const [a, mh, dh] = h.split('-').map(Number); const y = m + 1 < mh || (m + 1 === mh && d < dh) ? a + 1 : a; return d >= 1 && d <= ultimoDia(y, m) ? iso(Date.UTC(y, m, d)) : null; };
const proximoDia = (d, h) => { const [a, m, dh] = h.split('-').map(Number); for (let i = d >= dh ? 0 : 1; i < 13; i++) { const x = new Date(Date.UTC(a, m - 1 + i, 1)); if (d >= 1 && d <= ultimoDia(x.getUTCFullYear(), x.getUTCMonth())) return iso(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), d)); } return null; };

// No ditado não há vírgula: "às 20:30 meia hora". E nunca aceita a hora cortada no meio, "20" de "20:30".
const DEPOIS = `(?! ?[:h]? ?\\d{2}(?! ?(?:min|h|:))\\b)(?= *(?:$|[,.;:!?#)]|meia[ -]hora|m\\b|(?:\\d{1,3}|${nums}) ?(?:min|m\\b|h\\b|horas?\\b)|(?:e|da|de|do|no|na|em|com|para|pra|por|ate|hoje|amanha|depois|dia|nao|quer|sem|${dias})\\b))`;
const H = `(?:(\\d{1,2})(?: ?[:h] ?(\\d{2})(?: ?min|m\\b)?| e (\\d{2}|meia|quinze|vinte|trinta|quarenta)\\b| ?h(?:oras?|s)?\\b| horas?\\b)?|(${nums})(?: horas?)?(?: e (meia|quinze|vinte|trinta|quarenta(?: e cinco)?))?|(meio[ -]dia(?: e meia)?)|(meia[ -]noite))(?:,? (?:da|de) (manha|tarde|noite|madrugada))?`;
const ZERO = { meia: 30, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, 'quarenta e cinco': 45 };

// { hora, vaga }: vaga quando "às 3" pode ser de madrugada ou da tarde.
function montarHora(g) {
  const [d, minA, minB, nome, extra, meioDia, meiaNoite, periodo] = g;
  const min = minA ?? (minB && String(ZERO[minB] ?? minB));
  if (meioDia) return { hora: meioDia.includes('meia') ? '12:30' : '12:00' };
  if (meiaNoite) return { hora: '00:00' };
  let h = d !== undefined ? Number(d) : NUM[nome];
  const m = min !== undefined ? Number(min) : extra ? ZERO[extra] : 0;
  if (h > 23 || m > 59) return null;
  if ((periodo === 'tarde' && h < 12) || (periodo === 'noite' && h >= 5 && h < 12)) h += 12;
  else if (periodo === 'noite' && h === 12) h = 0;
  const hora = horaDe(h * 60 + m);
  return { hora, vaga: !periodo && h >= 1 && h <= 6 ? [hora, horaDe((h + 12) * 60 + m)] : null };
}

function lerHoras(l) {
  const achadas = [];
  let fim = null;
  l.tirar(new RegExp(`\\b(?:das?|do) ${H},? (?:as?|ate as?|ate o|ao) ${H}${DEPOIS}`), (...m) => {
    const a = montarHora(m.slice(1, 9)), b = montarHora(m.slice(9, 17));
    if (!a || !b) return false;
    // "Das duas às quatro da tarde": o período vale para os dois.
    if (m[16] && !m[8] && a.vaga && minutos(a.vaga[1]) < minutos(b.hora)) { a.hora = a.vaga[1]; a.vaga = null; }
    if (minutos(b.hora) <= minutos(a.hora) && b.vaga) { b.hora = b.vaga[1]; b.vaga = null; }
    achadas.push(a); fim = b.hora;
  });
  l.tirar(new RegExp(`(?:,? ?\\b(?:la )?(?:pelas?|as|a partir das?|por volta das?)|(?<=^|[ ,])(?:ao|a)(?= meio| meia)) ${H}${DEPOIS}`, 'g'), (...m) => { const h = montarHora(m.slice(1, 9)); if (!h) return false; achadas.push(h); });
  l.tirar(/(?<![\d:.,])(\d{1,2})(?::(\d{2})|h(\d{2})?(?: ?min\b|m\b)?)(?![\d:])(?:,? (?:da|de) (manha|tarde|noite|madrugada))?/g, (_, d, a, b, p) => { const h = montarHora([d, a ?? b, undefined, undefined, undefined, undefined, undefined, p]); if (!h) return false; achadas.push(h); });
  return { achadas, fim };
}

function lerDuracao(l) {
  let d = null;
  const antes = '(?:,? ?\\b(?:por|dura(?:ndo)?|durante|leva|com|de|umas?|uns|cerca de|duracao de)(?: umas?| uns| cerca de)? )?';
  const soma = (v) => { if (d !== null) return false; d = v; };
  l.tirar(new RegExp(`${antes}\\b(\\d{1,2}|${nums}) horas?(?: e (meia|\\d{1,2}|quinze|vinte|trinta|quarenta)(?: minutos)?)?(?: de duracao)?\\b`), (_, h, m) => soma(valorDe(h) * 60 + (m ? ZERO[m] ?? valorDe(m) : 0)));
  l.tirar(new RegExp(`${antes}\\bmeia[ -]hora\\b`), () => soma(30));
  l.tirar(new RegExp(`${antes}\\b(\\d{1,3}|${nums}) ?min(?:utos?)?\\b`), (_, m) => soma(valorDe(m)));
  return d;
}

function lerDatas(l, h) {
  const achadas = [], t0 = ms(h), dh = diaSemana(h);
  let prazo = false;
  const tirar = (re, f) => l.tirar(re, (...m) => { const d = f(...m); if (!d) return false; achadas.push({ data: d, pos: m[m.length - 2] }); if (/\bate\b/.test(m[0])) prazo = true; });
  const pre = '(?:,? ?\\b(?:ate (?:o |a )?|para (?:o |a )?|pra |no |na |em |neste |nesta |esta |este )?)';
  const r = (s, f) => tirar(new RegExp(pre + s, 'g'), f);
  r('antes d[oe] natal\\b', () => noMes(24, 11, h));
  r(`(?:o )?(?:fim|final) d[eo] (?:mes de )?(${meses})\\b`, (_, m) => { const i = MES.indexOf(m), [a, mh] = h.split('-').map(Number); return iso(Date.UTC(i + 1 < mh ? a + 1 : a, i + 1, 0)); });
  r(`(?:dia )?(\\d{1,2}|primeiro) de (${meses})(?: de (\\d{4}))?\\b`, (_, d, m, a) => { const n = d === 'primeiro' ? 1 : Number(d), i = MES.indexOf(m); return a ? (n <= ultimoDia(Number(a), i) && n ? iso(Date.UTC(Number(a), i, n)) : null) : noMes(n, i, h); });
  r('(?:dia )?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?\\b', (_, d, m, a) => { const i = Number(m) - 1, y = a && Number(a.length === 2 ? `20${a}` : a); if (i < 0 || i > 11 || !Number(d)) return null; return y ? (Number(d) <= ultimoDia(y, i) ? iso(Date.UTC(y, i, Number(d))) : null) : noMes(Number(d), i, h); });
  r(`dia (\\d{1,2})\\b(?! de (?:${meses}))`, (_, d) => proximoDia(Number(d), h));
  r('depois de amanha\\b', () => somar(h, 2));
  r('amanha\\b', () => somar(h, 1));
  r('hoje\\b', () => h);
  r(`daqui a (\\d{1,3}|${nums}) dias\\b`, (_, n) => somar(h, valorDe(n)));
  // Têm mais de uma leitura: "a segunda reunião", "terça parte", "quinta da semana que vem".
  l.t = l.t.replace(/(?<=(?:^| )(?:a|uma) )(segunda|terca|quarta|quinta|sexta)(?= [a-z])|(?:terca|quarta|quinta) parte|(?:domingo|segunda|terca|quarta|quinta|sexta|sabado) da (?:outra )?semana[^,#]*/g, (m) => '#'.repeat(m.length));
  r(`(${dias})(?:-feira)?(?: que vem)?\\b`, (_, d) => iso(t0 + (((SEM.indexOf(d) - dh + 7) % 7) || 7) * DIA));
  return { achadas: achadas.sort((a, b) => a.pos - b.pos), prazo };
}

export function lerPrioridade(texto) {
  const t = simples(texto);
  const diz = (p) => new RegExp(`\\b(?:${p})`).test(t) && !new RegExp(`(?:nao e|nao tem|nem e|sem|nada|pouco) (?:tao |muito |muita )?(?:${p})`).test(t);
  return diz('urgente|urgencia') ? 'critica' : diz('importante') ? 'alta' : null;
}

// Family só com o seu toque. Surpresa vai para a pessoal sem perguntar.
export function agendaDe(texto) {
  const t = simples(texto);
  if (/\b(?:surpresa|segredo|escondid[oa]|sem (?:ela|ele|eles|elas) saber|nao (?:pode|podem) saber|nao cont[ae])/.test(t)) return 'pessoal';
  return /\b(?:famil|esposa|minha mulher|filh[ao]|escola|colegio)/.test(t) ? null : 'pessoal';
}

function limparTitulo(texto, trechos) {
  let s = texto;
  for (const [a, b] of [...trechos].sort((x, y) => y[0] - x[0])) s = `${s.slice(0, a)} ${s.slice(b)}`;
  s = s.replace(/\b(?:não|nao|quer dizer|aliás|ou melhor),?\s*(?=$|,)/gi, ' ')
    .replace(/^\s*(?:urgente|importante|é urgente|é importante|ideia)\s*[,:]?\s+/i, '').replace(/,?\s*(?:é|e) (?:urgente|importante)\s*$/i, '')
    .replace(/\s+([,.;!?])/g, '$1').replace(/([,;])(?:\s*[,;])+/g, '$1').replace(/\s{2,}/g, ' ')
    .replace(/(?:[\s,;:]|\s(?:e|de|da|do|no|na|em|às|as|até|ate|para|por|melhor|com))+$/i, '').replace(/^[\s,;:.]+/, '').trim();
  if (simples(s).replace(/[^a-z]/g, '').length < 3) s = texto.trim();
  return s[0].toUpperCase() + s.slice(1);
}

export function entender(texto, hoje, agora = agoraSP()) {
  const l = new Leitura(texto), falta = new Set(), opcoes = {}, motivos = [];
  // "Sexta, não, melhor quinta": vale o que vem depois, e o app confirma.
  const corte = l.t.match(/^(.*?)(,? nao,|,? nao, melhor|,? quer dizer,?|,? alias,?|,? ou melhor,?|,? digo,)(.*)$/);
  let antiga = null;
  if (corte) {
    const antes = new Leitura(texto.slice(0, corte[1].length)), depois = new Leitura(texto.slice(corte[1].length));
    const a = lerDatas(antes, hoje).achadas, b = lerDatas(depois, hoje).achadas;
    if (a.length === 1 && b.length >= 1) {
      antiga = a[0].data;
      const ini = antes.trechos[0];
      l.trechos.push(ini, [corte[1].length, corte[1].length + corte[2].length]);
      l.t = '#'.repeat(ini[1] - ini[0]).padStart(ini[1], ' ').split('').map((c, i) => (c === '#' ? '#' : l.t[i])).join('') + l.t.slice(ini[1]);
    }
  }
  const valor = lerValor(l);
  const rep = lerRepeticao(l, hoje);
  const { achadas: horas, fim } = lerHoras(l);
  let duracao = lerDuracao(l);
  const { achadas: datas, prazo } = lerDatas(l, hoje);
  const unicas = [...new Set(datas.map((d) => d.data))];

  let data = rep.data || (unicas.length === 1 ? unicas[0] : null);
  if (unicas.length > 1) { falta.add('data'); opcoes.data = unicas.slice(0, 3); }
  if (antiga && data && antiga !== data) { falta.add('data'); opcoes.data = [data, antiga]; data = null; }

  let hora = null;
  const distintas = [...new Set(horas.map((h) => h.hora))];
  if (distintas.length === 1) {
    if (horas[0].vaga) { falta.add('hora'); opcoes.hora = horas[0].vaga; } else hora = horas[0].hora;
  } else if (distintas.length > 1) { falta.add('hora'); opcoes.hora = distintas.slice(0, 3); }
  if (fim && hora && duracao === null) duracao = (minutos(fim) - minutos(hora) + 1440) % 1440 || null;

  // Disse quando, mas sem um dia certo: "semana que vem", "30 de fevereiro".
  if (!data && !opcoes.data && !rep.r && new RegExp(`\\b(?:semana|mes|ano) que vem\\b|\\bproxim[ao] (?:semana|mes|ano)\\b|\\b\\d{1,2} de (?:${meses})\\b|\\bdia \\d{1,2}\\b`).test(l.t)) falta.add('data');

  const r = rep.r;
  if (rep.estranha) falta.add('repeticao');
  if (r && !data && !opcoes.data) {
    if (r.tipo === 'diaria') data = hora && hora <= agora ? somar(hoje, 1) : hoje;
    else if (r.tipo === 'semanal' && r.dias.length) { data = hoje; while (!r.dias.includes(diaSemana(data)) || (data === hoje && hora && hora <= agora)) data = somar(data, 1); }
    else if (r.tipo === 'semanal') falta.add('dias');
    else falta.add('inicio');
  }
  if (r?.tipo === 'mensal' && data && !r.dia) r.dia = Number(data.slice(8));

  const temHora = hora || opcoes.hora;
  const marcado = r && (duracao !== null || /\b(?:aula|reuniao|consulta|terapia|curso|ensaio|jogo|missa|culto|treino|academia)\b/.test(simples(texto))); // repete, mas tem hora marcada
  let tipo = /^\W*ideia\b/.test(simples(texto)) ? 'ideia' : temHora && !prazo && (!r || marcado) ? 'compromisso' : data || opcoes.data || r || prazo ? 'tarefa' : null;
  if (/^\W*(?:cancel|desmarc)/.test(simples(texto))) tipo = 'tarefa'; // pedido para cancelar não é um compromisso novo
  if (tipo === 'compromisso') {
    if (!data && !opcoes.data && !r) falta.add('data');
    if (duracao === null) falta.add('duracao');
  }
  const agenda = tipo === 'compromisso' ? agendaDe(texto) : null;
  if (tipo === 'compromisso' && !agenda) falta.add('agenda');
  // 0:00 do dia 22 é a virada do 21 para o 22: quase sempre a pessoa quer dizer o fim do dia.
  if (hora === '00:00' && data) { falta.add('virada'); }

  const prioridade = lerPrioridade(texto);
  if (prioridade) motivos.push(`Prioridade ${prioridade === 'critica' ? 'crítica' : 'alta'} porque você disse "${prioridade === 'critica' ? 'urgente' : 'importante'}".`);
  if (datas.length && data) motivos.push(`Data em ${dataCurta(data, '0000-01-01').replace(/ de \d{4}$/, '')}, lida da sua frase.`);
  if (r) motivos.push('Repete porque você disse que repete.');
  return { titulo: limparTitulo(texto, l.trechos), tipo, data, hora, duracao_min: duracao, prazo: !!(prazo && data), prioridade, recorrencia: r, valor, agenda, falta: [...falta], opcoes, motivos };
}
