// Peças de tela usadas por todas as telas. Todo texto da pessoa entra como texto puro, nunca como HTML.
import { PRIORIDADES, repeteTexto } from './regras.mjs';
import { agora, dataCurta, dataLonga, hoje, horaDe, minutos } from './tempo.mjs';

export function el(tag, attrs = {}, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v !== null && v !== undefined) n.setAttribute(k, v);
  }
  n.append(...filhos.flat(Infinity).filter((f) => f !== null && f !== undefined && f !== false));
  return n;
}
export function svg(tag, attrs, ...filhos) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...filhos);
  return n;
}
export const icone = (d) => svg('svg', { 'aria-hidden': 'true', width: 20, height: 20, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg('path', { d }));
export const VOLTAR = 'M12.5 4l-6 6 6 6', LUPA = 'M14 8.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0zM13 13l4.5 4.5', SETA = 'M7.5 4l6 6-6 6', MAIS = 'M10 4v12M4 10h12', TIRAR = 'M5 5l10 10M15 5L5 15', MIC = 'M10 2a3 3 0 0 1 3 3v4a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3zM4 9.5a6 6 0 0 0 12 0M10 15.5V18';
export const AJUSTES = 'M10 7.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2zM10 4.2a5.8 5.8 0 1 0 0 11.6 5.8 5.8 0 0 0 0-11.6zM10 2v2.2M10 15.8V18M2 10h2.2M15.8 10H18M4.3 4.3l1.6 1.6M14.1 14.1l1.6 1.6M4.3 15.7l1.6-1.6M14.1 5.9l1.6-1.6';

export const bt = (texto, classe, onclick, extra = {}) => el('button', { type: 'button', class: `bt ${classe}`, onclick, ...extra }, texto);
export const linkBt = (texto, classe, href) => el('a', { class: `bt ${classe}`, href }, texto);
export const ir = (h) => { location.hash = h; };
export const topo = (titulo, sub, volta = '#/') => el('header', { class: 'topo' }, el('a', { class: 'redondo', href: volta, 'aria-label': 'Voltar' }, icone(VOLTAR)), el('div', {}, el('h1', { tabindex: -1 }, titulo), sub && el('p', { class: 'apoio mude' }, sub)));
export const duasLinhas = (a, b, alerta) => el('div', {}, el('div', { class: 'forte' }, a), b && el('div', { class: 'apoio mude' }, b), alerta && el('div', { class: 'espera' }, alerta));
export const minuscula = (s) => s[0].toLowerCase() + s.slice(1);
export const quandoTexto = (x, longo) => {
  if (!x.data) return x.hora ? `Dia a definir, às ${x.hora}` : 'Sem data';
  const d = `${x.prazo ? 'Até ' : ''}${longo && !x.prazo ? dataLonga(x.data) : x.prazo ? minuscula(dataCurta(x.data)) : dataCurta(x.data)}`;
  if (!x.hora) return d;
  return x.duracao_min ? `${d}, das ${x.hora} às ${horaDe(minutos(x.hora) + x.duracao_min)}` : `${d}, às ${x.hora}`;
};
export const momento = (t) => `${dataCurta(hoje(t))} às ${agora(t)}`;
export const ESTADO = { aberto: 'a fazer', concluido: 'concluído', excluido: 'excluído' };
export const linhaItem = (x, espera) => el('a', { class: 'item', href: `#/item/${x.id}` }, duasLinhas(x.titulo, x.estado === 'concluido' ? `Concluído ${minuscula(momento(x.concluido_em))}` : [quandoTexto(x), x.recorrencia && minuscula(repeteTexto(x.recorrencia))].filter(Boolean).join(', '), espera && 'Tem pergunta esperando você'), x.prioridade && el('em', {}, PRIORIDADES[x.prioridade]));
