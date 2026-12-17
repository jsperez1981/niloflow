// Junta o iPhone com o Drive, campo por campo, e volta para uma cópia antiga. Nada aqui grava.
import { chave } from './copia.mjs';
import { faltaDepois } from './regras.mjs';
import { hoje as dataDe } from './tempo.mjs';

export const CAMPOS = ['titulo', 'tipo', 'data', 'hora', 'duracao_min', 'prioridade', 'categoria', 'responsavel', 'recorrencia', 'valor', 'prazo', 'andamento', 'depende_de', 'estado', 'agenda'];
const ordenado = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenado(v[k])])) : Array.isArray(v) ? v.map(ordenado) : v);
export const igual = (a, b) => JSON.stringify(ordenado(a ?? null)) === JSON.stringify(ordenado(b ?? null));
const unir = (a, b) => [...new Set([...(a || []), ...(b || [])])];
const porId = (l) => { const m = new Map(); for (const v of l) { if (!m.has(v.id)) m.set(v.id, []); m.get(v.id).push(v); } return m; };

// Etapas: uma por uma. Incluída fica, tirada sai, marcada vale.
function etapas(base, a, b) {
  const [mb, ma, mB] = [base, a, b].map((l) => new Map((l || []).map((e) => [e.id, e]))), l = [];
  for (const e of [...(a || []), ...(b || []).filter((x) => !ma.has(x.id))]) {
    const o = mb.get(e.id), x = ma.get(e.id), y = mB.get(e.id);
    if (o && (!x || !y)) continue;
    l.push(!x || !y || igual(x, y) ? e : igual(x, o) ? y : x);
  }
  return l;
}

// base = última versão em comum. Só vira dúvida o campo que mudou nos dois lados para valores diferentes.
export function mesclar(base, aqui, la) {
  const r = { agenda: null, ...(aqui.alterado_em >= la.alterado_em ? { ...la, ...aqui } : { ...aqui, ...la }) }, duvidas = [];
  for (const c of CAMPOS) {
    if (igual(aqui[c], la[c]) || igual(la[c], base[c])) r[c] = aqui[c] ?? null;
    else if (igual(aqui[c], base[c])) r[c] = la[c] ?? null;
    else { r[c] = aqui[c] ?? null; duvidas.push({ campo: c, aqui: aqui[c] ?? null, la: la[c] ?? null }); }
  }
  // Entre "feito" e "a fazer", fica à vista até você responder. Feito ou excluído dos dois lados vale o mais novo.
  const d = duvidas.findIndex((x) => x.campo === 'estado');
  if (d >= 0) { const l = [aqui, la]; if (l.some((x) => x.estado === 'aberto')) r.estado = 'aberto'; else { r.estado = (aqui.alterado_em >= la.alterado_em ? aqui : la).estado; duvidas.splice(d, 1); } }
  if (r.estado !== 'aberto') { const novo = aqui.alterado_em >= la.alterado_em ? aqui : la; for (const x of duvidas.splice(0)) r[x.campo] = novo[x.campo] ?? null; }
  r.concluido_em = r.estado === 'concluido' ? Math.max(aqui.concluido_em || 0, la.concluido_em || 0) || null : null;
  if (aqui.etapas || la.etapas) r.etapas = etapas(base.etapas, aqui.etapas, la.etapas);
  r.agenda_vez = Math.max(aqui.agenda_vez || 0, la.agenda_vez || 0);
  r.fixos = unir(aqui.fixos, la.fixos);
  r.aceitos = unir(aqui.aceitos, la.aceitos);
  r.opcoes = { ...la.opcoes, ...aqui.opcoes };
  r.falta = faltaDepois(r, { ...r, falta: unir(aqui.falta, la.falta) });
  r.duvidas = [...(aqui.duvidas || []), ...(la.duvidas || [])].filter((x, i, l) => !duvidas.some((y) => y.campo === x.campo) && l.findIndex((y) => y.campo === x.campo) === i).concat(duvidas);
  if (!r.duvidas.length) delete r.duvidas;
  return r;
}

// Apagado nos dois lados: fica a hora mais antiga, para os dois chegarem ao mesmo resultado.
export function juntarDrive(aqui, la, agora = Date.now()) {
  const locais = new Map(aqui.itens.map((x) => [x.id, x])), sumiuAqui = new Map(aqui.apagados.map((a) => [a.id, a])), sumiuLa = new Set(la.apagados.map((a) => a.id));
  const vAqui = porId(aqui.versoes), vLa = porId(la.versoes);
  const r = { gravar: [], apagar: aqui.itens.filter((x) => sumiuLa.has(x.id)).map((x) => x.id), apagados: la.apagados.filter((a) => !(sumiuAqui.get(a.id)?.em <= a.em)).map((a) => ({ ...sumiuAqui.get(a.id), ...a })), duvidas: 0 };
  for (const x of la.itens) {
    if (sumiuAqui.has(x.id) || sumiuLa.has(x.id)) continue;
    const local = locais.get(x.id), a = vAqui.get(x.id) || [], b = [...(vLa.get(x.id) || [])];
    if (!b.some((v) => v.em === x.alterado_em)) b.push({ id: x.id, versao: x.versao, em: x.alterado_em, por: 'você', resumo: 'Veio do Drive', item: x });
    if (!local) { r.gravar.push({ item: x, versoes: b }); continue; }
    const tenho = new Set(a.map(chave)), tem = new Set(b.map(chave)), novas = b.filter((v) => !tenho.has(chave(v)));
    if (!novas.length) continue;
    const todas = [...a, ...novas].sort((p, q) => p.em - q.em || p.versao - q.versao);
    let item;
    if (a.every((v) => tem.has(chave(v)))) item = x; // só o Drive andou
    else {
      const base = a.filter((v) => tem.has(chave(v))).at(-1)?.item || {};
      item = mesclar(base, local, x);
      r.duvidas += item.duvidas?.length || 0;
      const em = Math.max(agora, ...todas.map((v) => v.em + 1));
      item = { ...item, alterado_em: em };
      todas.push({ id: x.id, em, por: 'o app', resumo: item.duvidas ? 'Juntou iPhone e Drive, com uma dúvida' : 'Juntou iPhone e Drive', item });
    }
    const versoes = todas.map((v, i) => ({ ...v, versao: i + 1, item: { ...v.item, versao: i + 1 } }));
    r.gravar.push({ item: { ...item, versao: versoes.length }, versoes });
  }
  return r;
}

// Volta para como estava na cópia. Cria versões novas: nada do que veio depois se perde.
export function voltar(aqui, copia, nome, agora = Date.now()) {
  const locais = new Map(aqui.itens.map((x) => [x.id, x])), sumiu = new Set(aqui.apagados.map((a) => a.id)), vAqui = porId(aqui.versoes), vLa = porId(copia.versoes);
  const r = { voltam: 0, novos: 0, iguais: 0, barrados: 0, ficam: 0, gravar: [], apagados: [] };
  for (const x of copia.itens) {
    if (sumiu.has(x.id)) { r.barrados++; continue; }
    const local = locais.get(x.id);
    locais.delete(x.id);
    if (!local) { r.novos++; r.gravar.push({ item: x, versoes: vLa.get(x.id) || [{ id: x.id, versao: x.versao, em: x.alterado_em, por: 'você', resumo: 'Veio da cópia', item: x }] }); continue; }
    if ([...CAMPOS, 'etapas', 'concluido_em', 'duvidas', 'junto_de', 'organiza'].every((c) => igual(local[c], x[c]))) { r.iguais++; continue; }
    const item = { ...x, versao: local.versao + 1, alterado_em: Math.max(agora, local.alterado_em + 1) };
    r.voltam++;
    r.gravar.push({ item, versoes: [...(vAqui.get(x.id) || []), { id: x.id, versao: item.versao, em: item.alterado_em, por: 'você', resumo: `Voltou para a cópia de ${nome}`, item }] });
  }
  r.ficam = locais.size;
  return r;
}

// Divide tudo nos arquivos do Drive. A conferência automática lê só os abertos, que é o arquivo pequeno.
export function separar({ itens, versoes, apagados }) {
  const f = new Map(), pôr = (n) => { if (!f.has(n)) f.set(n, { itens: [], versoes: [], apagados: [] }); return f.get(n); }, onde = new Map();
  pôr('abertos-versoes.json');
  pôr('abertos.json').apagados = apagados.map(({ id, em }) => ({ id, em })).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const x of [...itens].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const nome = x.estado === 'aberto' ? 'abertos.json' : `concluidos-${dataDe(x.estado === 'concluido' ? x.concluido_em : x.alterado_em).slice(0, 4)}.json`;
    pôr(nome).itens.push(x);
    onde.set(x.id, x.estado === 'aberto' ? 'abertos-versoes.json' : nome);
  }
  for (const v of [...versoes].sort((a, b) => (a.id === b.id ? a.versao - b.versao : a.id < b.id ? -1 : 1))) if (onde.has(v.id)) f.get(onde.get(v.id)).versoes.push(v);
  return new Map([...f].map(([n, c]) => [n, JSON.stringify({ app: 'niloflow', formato: 1, parte: n.slice(0, -5), ...c })]));
}
// Reúne arquivos soltos. O mesmo item em dois arquivos, no meio de uma mudança: vale o mais novo.
export function reunir(partes) {
  const itens = new Map(), versoes = new Map(), apagados = new Map();
  for (const p of partes) {
    for (const x of p.itens) if (!itens.has(x.id) || itens.get(x.id).alterado_em < x.alterado_em) itens.set(x.id, x);
    for (const v of p.versoes) versoes.set(`${v.id}|${chave(v)}`, v);
    for (const a of p.apagados) apagados.set(a.id, a);
  }
  return { itens: [...itens.values()], versoes: [...versoes.values()].filter((v) => itens.has(v.id)), apagados: [...apagados.values()] };
}
