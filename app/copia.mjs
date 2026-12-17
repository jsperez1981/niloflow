// Cópia em arquivo: montar, conferir e juntar. Nada aqui grava; quem grava é dados.mjs, em uma operação só.
import { AGENDAS, PRIORIDADES, QUEM, REPETE, TIPOS, ANDAMENTO } from './regras.mjs';
import { ms, iso } from './tempo.mjs';

export const LIMITE = 20e6; // 20 MB
const ESTADOS = new Set(['aberto', 'concluido', 'excluido']);

export const montar = ({ itens, versoes, apagados }, agora = Date.now()) => JSON.stringify({ app: 'niloflow', formato: 1, exportado_em: agora, itens, versoes, apagados: apagados.map(({ id, em }) => ({ id, em })) });

const texto = (v, max) => typeof v === 'string' && v.length <= max;
const vazio = (v) => v === null || v === undefined;
const inteiro = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const id = (v) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);
const dia = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(ms(v)) && iso(ms(v)) === v;
const lista = (v, f, max = 500) => Array.isArray(v) && v.length <= max && v.every(f);
const DUVIDAS = new Set(['titulo', 'tipo', 'data', 'hora', 'duracao_min', 'prioridade', 'categoria', 'responsavel', 'recorrencia', 'valor', 'prazo', 'andamento', 'depende_de', 'estado', 'agenda']);
const versaoValida = (v) => !!v && id(v.id) && v.item?.id === v.id && inteiro(v.versao, 1, 1e6) && momento(v.em) && texto(v.por, 100) && texto(v.resumo, 5000) && itemValido(v.item);
const apagadoValido = (a) => id(a?.id) && momento(a.em);
const momento = (v) => inteiro(v, 0, 8e15);

// Confere campo por campo. Um arquivo com defeito é recusado inteiro, para não entrar dado quebrado no app.
function itemValido(x) {
  const r = x?.recorrencia;
  return !!x && typeof x === 'object' && id(x.id) && texto(x.titulo, 2000) && !!x.titulo.trim() && ESTADOS.has(x.estado)
    && inteiro(x.versao, 1, 1e6) && momento(x.criado_em) && momento(x.alterado_em) && (vazio(x.concluido_em) || momento(x.concluido_em)) && (x.estado !== 'concluido' || momento(x.concluido_em))
    && (vazio(x.data) || dia(x.data)) && (vazio(x.hora) || (typeof x.hora === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x.hora))) && (vazio(x.duracao_min) || inteiro(x.duracao_min, 1, 1440))
    && (vazio(x.tipo) || Object.hasOwn(TIPOS, x.tipo)) && (vazio(x.prioridade) || Object.hasOwn(PRIORIDADES, x.prioridade)) && (vazio(x.responsavel) || Object.hasOwn(QUEM, x.responsavel)) && (vazio(x.andamento) || Object.hasOwn(ANDAMENTO, x.andamento))
    && (vazio(x.categoria) || texto(x.categoria, 200)) && (vazio(x.frase) || texto(x.frase, 5000)) && (vazio(x.valor) || (Number.isFinite(x.valor) && x.valor >= 0))
    && (vazio(r) || (Object.hasOwn(REPETE, r?.tipo) && (vazio(r.dias) || lista(r.dias, (d) => inteiro(d, 0, 6), 7)) && (vazio(r.dia) || inteiro(r.dia, 1, 31))))
    && ['falta', 'motivos', 'aceitos', 'fixos'].every((k) => vazio(x[k]) || lista(x[k], (v) => texto(v, 2000)))
    && (vazio(x.opcoes) || (typeof x.opcoes === 'object' && Object.entries(x.opcoes).every(([k, l]) => lista(l, k === 'data' ? dia : (v) => texto(v, 40), 20))))
    && (vazio(x.agenda) || Object.hasOwn(AGENDAS, x.agenda)) && (vazio(x.agenda_vez) || inteiro(x.agenda_vez, 0, 1e5))
    && (vazio(x.ia) || x.ia === 'fila' || x.ia === 'feita') && (vazio(x.assunto) || texto(x.assunto, 60)) && (vazio(x.dividir) || lista(x.dividir, (t) => texto(t, 2000), 10)) && (vazio(x.cancelar) || lista(x.cancelar, id, 5)) && (vazio(x.ia_sugeriu) || (typeof x.ia_sugeriu === 'object' && Object.values(x.ia_sugeriu).every((t) => texto(t, 200))))
    && ['juntar', 'junto_de', 'organiza'].every((k) => vazio(x[k]) || id(x[k])) && (vazio(x.organizado) || organizadoValido(x.organizado))
    && (vazio(x.depende_de) || id(x.depende_de)) && (vazio(x.vez_de) || id(x.vez_de)) && (vazio(x.etapas) || lista(x.etapas, (e) => id(e?.id) && texto(e.texto, 500) && typeof e.feita === 'boolean')) && (vazio(x.duvidas) || lista(x.duvidas, (d) => duvidaValida(x, d), 20));
}

const linhaValida = (l) => texto(l?.texto, 2000) && lista(l.notas, id, 40);
const organizadoValido = (o) => typeof o === 'object' && (vazio(o.resumo) || texto(o.resumo, 2000)) && lista(o.notas, id, 40) && lista(o.grupos, (g) => texto(g?.titulo, 200) && lista(g.linhas, linhaValida, 200), 30) && lista(o.duvidas, linhaValida, 20);

// Dúvida da junção: o valor do outro lado precisa caber no campo.
const duvidaValida = (x, d) => !!d && DUVIDAS.has(d.campo) && [d.aqui, d.la].every((v) => itemValido({ ...x, duvidas: undefined, [d.campo]: v, ...(d.campo === 'estado' ? { concluido_em: x.concluido_em || 1 } : {}) }));

// Uma parte do Drive tem as mesmas regras, mas as versões podem estar em outro arquivo.
export function lerParte(conteudo) {
  if (!conteudo.trim()) return { itens: [], versoes: [], apagados: [] };
  let c;
  try { c = JSON.parse(conteudo); } catch { c = null; }
  if (c?.app === 'niloflow' && c.formato > 1) throw new Error('O arquivo do Drive é de uma versão mais nova do app. Atualize o Niloflow.');
  if (c?.app !== 'niloflow' || !lista(c.itens, itemValido, 1e6) || new Set(c.itens.map((x) => x.id)).size !== c.itens.length || !lista(c.versoes, versaoValida, 1e6) || !lista(c.apagados, apagadoValido, 1e6)) throw new Error('Um arquivo do Drive está com defeito. Nada foi mudado.');
  return { itens: c.itens, versoes: c.versoes, apagados: c.apagados };
}

export function ler(conteudo) {
  let c;
  try { c = JSON.parse(conteudo); } catch { throw new Error('Este arquivo não é uma cópia do Niloflow.'); }
  if (c?.app !== 'niloflow' || !Array.isArray(c.itens) || !Array.isArray(c.versoes)) throw new Error('Este arquivo não é uma cópia do Niloflow.');
  if (c.formato !== 1) throw new Error('Esta cópia é de uma versão mais nova. Atualize o Niloflow e tente de novo.');
  const ids = new Set(c.itens.map((x) => x?.id));
  if (ids.size !== c.itens.length || !c.itens.every(itemValido) || !momento(c.exportado_em)
    || !c.versoes.every((v) => versaoValida(v) && ids.has(v.id))
    || !lista(c.apagados ?? [], apagadoValido, 1e6)) throw new Error('A cópia está com defeito. Nada foi mudado.');
  return { itens: c.itens, versoes: c.versoes, apagados: c.apagados ?? [], exportado_em: c.exportado_em };
}

export const chave = (v) => `${v.em}|${JSON.stringify({ ...v.item, versao: 0 }, Object.keys({ ...v.item }).sort().concat('tipo', 'dias', 'dia', 'id', 'texto', 'feita', 'data', 'hora', 'campo', 'aqui', 'la', 'categoria', 'resumo', 'grupos', 'duvidas', 'linhas', 'notas', 'titulo'))}`;
const porId = (l) => { const m = new Map(); for (const v of l) { if (!m.has(v.id)) m.set(v.id, []); m.get(v.id).push(v); } return m; };

// Junta as versões dos dois lados. A mais recente vira a atual e as outras ficam guardadas.
// O que você apagou definitivamente não volta.
export function juntar(aqui, copia) {
  const apagados = new Set(aqui.apagados.map((a) => a.id)), locais = new Map(aqui.itens.map((x) => [x.id, x]));
  const vAqui = porId(aqui.versoes), vCopia = porId(copia.versoes);
  const r = { novos: 0, atualizados: 0, guardados: 0, iguais: 0, barrados: 0, gravar: [], apagados: copia.apagados.filter((a) => !apagados.has(a.id) && !locais.has(a.id)) };
  for (const x of copia.itens) {
    if (apagados.has(x.id)) { r.barrados++; continue; }
    const local = locais.get(x.id), a = vAqui.get(x.id) || [], b = [...(vCopia.get(x.id) || [])];
    if (!b.some((v) => v.em === x.alterado_em)) b.push({ id: x.id, versao: x.versao, em: x.alterado_em, por: 'você', resumo: 'Veio da cópia', item: x });
    // Item que não existe aqui entra exatamente como está na cópia.
    if (!local) { r.gravar.push({ item: x, versoes: b }); r.novos++; continue; }
    const vistas = new Set(a.map(chave)), novas = b.filter((v) => !vistas.has(chave(v)));
    if (!novas.length) { r.iguais++; continue; }
    const todas = [...a, ...novas].sort((p, q) => p.em - q.em || p.versao - q.versao).map((v, i) => ({ ...v, versao: i + 1, item: { ...v.item, versao: i + 1 } }));
    r.gravar.push({ item: todas.at(-1).item, versoes: todas });
    if (todas.at(-1).em > local.alterado_em) r.atualizados++; else r.guardados++;
  }
  return r;
}
