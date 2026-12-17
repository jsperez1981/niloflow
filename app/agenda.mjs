// Compara os compromissos do app com a agenda do Google e decide o que fazer. Nada aqui grava nem envia.
import { faltaDepois } from './regras.mjs';
import { agora, hoje as dataDe, minutos, ms } from './tempo.mjs';

export const CALENDARIOS = { pessoal: 'Pessoal', family: 'Family' };
// O app só mexe em evento com este código, que ele mesmo criou. Os outros são só lidos.
export const EVENTO = /^nf[0-9a-v]{8,100}$/;
export const idEvento = (x) => `nf${/^[0-9a-f-]+$/.test(x.id) ? x.id.replace(/-/g, '') : Array.from(new TextEncoder().encode(x.id), (b) => b.toString(16).padStart(2, '0')).join('')}${x.agenda_vez ? `v${x.agenda_vez}` : ''}`;
const marca = (t) => { let h = 5381; for (const c of t) h = (h * 33 + c.codePointAt(0)) >>> 0; return h.toString(36); };
// "base" é o que o app escreveu por último. Guarda dia, hora, duração e uma soma do título, nunca o título.
export const base = (e) => `${e.data}|${e.hora ?? ''}|${e.duracao_min ?? ''}|${marca(e.titulo || '')}`;

// Evento do Google no formato do app, no horário de São Paulo.
export function lerEvento(e, cal) {
  const meu = EVENTO.test(e.id) ? { item: e.item, base: e.base } : {}, comum = { id: e.id, cal, titulo: e.titulo || 'Sem título', livre: !!e.livre, ...meu };
  if (e.dia) return { ...comum, data: e.dia, ate: e.ateDia || e.dia, hora: null, duracao_min: null };
  const a = Date.parse(e.de), b = Date.parse(e.ate);
  return { ...comum, data: dataDe(a), hora: agora(a), duracao_min: Math.max(1, Math.round((b - a) / 6e4)) };
}
// Os que não são do app aparecem no plano do dia e nos conflitos, só para ver.
export const externos = (eventos) => eventos.filter((e) => !EVENTO.test(e.id)).map((e) => ({ id: `ev-${e.cal}-${e.id}`, externo: e.cal, titulo: e.titulo, estado: 'aberto', data: e.data, ate: e.ate, hora: e.livre ? null : e.hora, horaLivre: e.livre ? e.hora : null, duracao_min: e.livre ? null : e.duracao_min }));

const TRAVAM = ['data', 'hora', 'duracao', 'virada', 'agenda', 'inicio', 'dias', 'repeticao'];
export const vaiParaAgenda = (x, hoje) => x.estado === 'aberto' && x.tipo === 'compromisso' && Object.hasOwn(CALENDARIOS, x.agenda || '') && !!x.data && x.data >= hoje && !!x.hora && !!x.duracao_min && !x.duvidas?.length && !x.dividir?.length && !x.cancelar?.length && !(x.falta || []).some((f) => TRAVAM.includes(f));

// eventos: os do app e os outros, de hoje em diante. O que o app quer e não achou vai para "procurar".
export function planejar({ itens, apagados, eventos, hoje }) {
  const r = { gravar: [], apagar: [], aceitar: [], avisos: [], procurar: [] }, porId = new Map(itens.map((x) => [x.id, x])), sumiu = new Set(apagados.map((a) => a.id));
  const meus = new Map(eventos.filter((e) => EVENTO.test(e.id)).map((e) => [`${e.cal} ${e.id}`, e])), usados = new Set();
  for (const x of itens) {
    if (!vaiParaAgenda(x, hoje)) continue;
    const id = idEvento(x), k = `${x.agenda} ${id}`, e = meus.get(k);
    usados.add(k);
    if (e) comparar(r, x, e); else r.procurar.push({ x, id, cal: x.agenda });
  }
  for (const [k, e] of meus) {
    if (usados.has(k)) continue;
    const x = porId.get(e.item);
    if (!x) { if (sumiu.has(e.item)) r.apagar.push({ id: e.id, cal: e.cal }); continue; } // desconhecido pode ter vindo de outro aparelho
    const vez = Number(e.id.split('v')[1] || 0);
    if (vez < (x.agenda_vez || 0)) continue; // vez já concluída do que se repete
    if (x.estado === 'concluido' && e.cal === x.agenda && vez === (x.agenda_vez || 0)) continue; // feito continua na agenda
    if (x.estado === 'aberto' && x.agenda === e.cal && !x.hora && !e.hora && x.data === e.data) continue; // virou dia inteiro no Google
    if (x.duvidas?.length) continue; // espera a sua resposta
    r.apagar.push({ id: e.id, cal: e.cal });
  }
  return r;
}
export function comparar(r, x, e) {
  const app = base(x), google = base(e);
  if (google === app) { if (e.base !== app) r.gravar.push({ x, id: e.id, cal: e.cal }); return; }
  if (google === e.base) r.gravar.push({ x, id: e.id, cal: e.cal });
  else {
    const evento = { id: e.id, titulo: e.titulo, data: e.data, hora: e.hora, duracao_min: e.duracao_min };
    // Mudou só no Google: o app acompanha. Mudou nos dois, ou não cabe no app: pergunta.
    if (app === e.base && cabeNoApp(e)) r.aceitar.push({ x, cal: e.cal, evento }); else r.avisos.push({ tipo: 'mudou', item: x.id, cal: e.cal, evento });
  }
}

// O que muda no item quando vale o que está na agenda.
export function valeAgenda(x, e) {
  const m = { titulo: e.titulo, data: e.data, hora: e.hora, duracao_min: e.duracao_min };
  return { ...m, falta: faltaDepois({ ...x, ...m }, x) };
}
export const cabeNoApp = (e) => e.duracao_min === null || (e.duracao_min >= 1 && e.duracao_min <= 1440);
export const fimDe = (x) => new Date(ms(x.data) + (minutos(x.hora) + x.duracao_min) * 6e4).toISOString().slice(0, 16);
