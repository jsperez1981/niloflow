// Banco no próprio aparelho. Cada mudança grava o item e a versão na mesma operação: ou vão os dois, ou nenhum.
import { proxima } from './tempo.mjs';

let db;
export function abrir(nome = 'niloflow') {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(nome, 3);
    r.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) {
        r.result.createObjectStore('itens', { keyPath: 'id' });
        r.result.createObjectStore('versoes', { keyPath: ['id', 'versao'] });
      }
      // Só o código do item apagado, sem texto nenhum, para uma cópia antiga não trazer ele de volta.
      if (e.oldVersion < 2) r.result.createObjectStore('apagados', { keyPath: 'id' });
      // O que o app já enviou e já viu no Drive.
      if (e.oldVersion < 3) r.result.createObjectStore('estado', { keyPath: 'k' });
    };
    r.onsuccess = () => { db = r.result; db.onversionchange = () => db.close(); ok(); };
    r.onerror = () => erro(r.error);
    r.onblocked = () => erro(new Error('Feche as outras abas do Niloflow'));
  });
}

function operar(modo, f) {
  return new Promise((ok, erro) => {
    const t = db.transaction(['itens', 'versoes', 'apagados', 'estado'], modo, { durability: 'strict' });
    let r;
    t.oncomplete = () => ok(r);
    t.onerror = t.onabort = () => erro(t.error || new Error('Não gravou'));
    f(t.objectStore('itens'), t.objectStore('versoes'), (v) => { r = v; }, t, t.objectStore('apagados'), t.objectStore('estado'));
  });
}
const faixaDe = (id) => IDBKeyRange.bound([id, 0], [id, Infinity]);
export const novoId = () => crypto.randomUUID();

export const todos = () => operar('readonly', (i, v, ok) => { i.getAll().onsuccess = (e) => ok(e.target.result); });
export const um = (id) => operar('readonly', (i, v, ok) => { i.get(id).onsuccess = (e) => ok(e.target.result); });
export const versoes = (id) => operar('readonly', (i, v, ok) => { v.getAll(faixaDe(id)).onsuccess = (e) => ok(e.target.result.reverse()); });

const gravar = (i, v, item, resumo, por) => { i.put(item); v.add({ id: item.id, versao: item.versao, em: item.alterado_em, por, resumo, item }); };

export function criar(dados, resumo, por = 'você') {
  const t = Date.now();
  const item = { responsavel: 'voce', categoria: null, ...dados, id: novoId(), versao: 1, estado: 'aberto', criado_em: t, alterado_em: t };
  return operar('readwrite', (i, v, ok) => { gravar(i, v, item, resumo, por); ok(item); });
}

// "mudar" recebe o item como está no banco agora, e não como estava na tela.
export function alterar(id, mudar, resumo, por = 'você') {
  return operar('readwrite', (i, v, ok, t) => {
    i.get(id).onsuccess = (e) => {
      const a = e.target.result;
      if (!a) { t.abort(); return; }
      const m = mudar(a);
      const b = { ...a, ...m, id, versao: a.versao + 1, alterado_em: Date.now() };
      gravar(i, v, b, typeof resumo === 'function' ? resumo(a, b) : resumo, por);
      ok(b);
    };
  });
}

// O que repete não termina: guarda a vez concluída no histórico e passa para a próxima data.
export function concluir(id, hoje) {
  return operar('readwrite', (i, v, ok, t) => {
    i.get(id).onsuccess = (e) => {
      const a = e.target.result;
      if (!a) { t.abort(); return; }
      const agora = Date.now();
      if (a.recorrencia && a.data) {
        const vez = { ...a, agenda: null, id: novoId(), versao: 1, estado: 'concluido', recorrencia: null, vez_de: a.id, concluido_em: agora, alterado_em: agora };
        let d = proxima(a.data, a.recorrencia);
        while (d < hoje) d = proxima(d, a.recorrencia);
        gravar(i, v, vez, 'Concluído, uma vez do que se repete', 'você');
        const b = { ...a, data: d, aceitos: [], andamento: null, agenda_vez: (a.agenda_vez || 0) + 1, ...(a.etapas ? { etapas: a.etapas.map((p) => ({ ...p, feita: false })) } : {}), versao: a.versao + 1, alterado_em: agora };
        gravar(i, v, b, `Vez de ${a.data.slice(8)}/${a.data.slice(5, 7)} concluída`, 'você');
        ok({ item: b, vez: vez.id, data: a.data, andamento: a.andamento ?? null, etapas: a.etapas });
      } else {
        const b = { ...a, estado: 'concluido', concluido_em: agora, versao: a.versao + 1, alterado_em: agora };
        gravar(i, v, b, 'Concluído', 'você');
        ok({ item: b });
      }
    };
  });
}

const tirar = (i, v, id) => { i.delete(id); v.delete(faixaDe(id)); };

export function desfazerConclusao({ item, vez, data, andamento, etapas }) {
  return operar('readwrite', (i, v, ok, t) => {
    i.get(item.id).onsuccess = (e) => {
      const a = e.target.result;
      if (!a) { t.abort(); return; }
      if (vez) tirar(i, v, vez);
      gravar(i, v, { ...a, ...(vez ? { data, andamento, agenda_vez: Math.max(0, (a.agenda_vez || 1) - 1), ...(etapas ? { etapas } : {}) } : { estado: 'aberto', concluido_em: null }), versao: a.versao + 1, alterado_em: Date.now() }, 'Conclusão desfeita', 'você');
    };
  });
}

// Sem volta: o item, todas as versões e as vezes já concluídas dele.
const novo = (dados, t) => ({ responsavel: 'voce', categoria: null, ...dados, id: novoId(), versao: 1, estado: 'aberto', criado_em: t, alterado_em: t });
// Um registro com vários pedidos vira um item para cada. O original sai das telas e dá para recuperar.
export const dividir = (id, partes) => operar('readwrite', (i, v, ok, t) => {
  i.get(id).onsuccess = (e) => {
    const a = e.target.result, agora = Date.now();
    if (!a || a.estado !== 'aberto') { t.abort(); return; }
    const novos = partes.map((p, n) => novo(p, agora + n));
    for (const x of novos) gravar(i, v, x, 'Separado de um registro', 'você');
    gravar(i, v, { ...a, dividir: null, estado: 'excluido', versao: a.versao + 1, alterado_em: agora }, `Separado em ${novos.length} itens`, 'você');
    ok(novos);
  };
});
// Muda vários itens de uma vez: ou todos, ou nenhum.
export const alterarVarios = (ids, mudar, resumo, por = 'você') => operar('readwrite', (i, v, ok) => {
  for (const id of ids) i.get(id).onsuccess = (e) => { const a = e.target.result; if (!a) return; const b = { ...a, ...mudar(a), id, versao: a.versao + 1, alterado_em: Date.now() }; gravar(i, v, b, typeof resumo === 'function' ? resumo(a, b) : resumo, por); };
  ok(true);
});

// Junta anotações a uma ideia ou projeto. Elas saem das telas, inteiras, e quem já estava nelas vem junto. Devolve como desfazer.
export const juntarNotas = (ids, alvo) => operar('readwrite', (i, v, ok, t) => { i.getAll().onsuccess = (e) => {
  const l = e.target.result, agora = Date.now(), antes = [];
  if (l.find((x) => x.id === alvo)?.estado !== 'aberto' || ids.includes(alvo)) { t.abort(); return; }
  for (const x of l) {
    if (!(ids.includes(x.id) && x.estado === 'aberto') && !(x.estado === 'excluido' && ids.includes(x.junto_de))) continue;
    antes.push({ id: x.id, estado: x.estado, junto_de: x.junto_de || null, juntar: x.juntar || null });
    gravar(i, v, { ...x, estado: 'excluido', junto_de: alvo, juntar: null, versao: x.versao + 1, alterado_em: agora }, 'Juntada a outra anotação', 'você');
  }
  ok(antes);
}; });
export const separarNotas = (antes) => operar('readwrite', (i, v, ok) => {
  for (const { id, ...m } of antes) i.get(id).onsuccess = (e) => { const a = e.target.result; if (a) gravar(i, v, { ...a, ...m, versao: a.versao + 1, alterado_em: Date.now() }, m.estado === 'aberto' ? 'Separada da outra anotação' : 'Junção desfeita', 'você'); };
  ok(true);
});
// A organização aprovada é um registro à parte: some junto se uma das anotações dela for apagada de vez.
export const guardarOrganizacao = (id, organizado, titulo) => operar('readwrite', (i, v, ok, t) => { i.get(id).onsuccess = (e) => {
  const a = e.target.result, agora = Date.now();
  if (a?.estado !== 'aberto') { t.abort(); return; }
  const o = { ...novo({ titulo: 'Organização', organiza: id, organizado }, agora), estado: 'excluido' };
  gravar(i, v, o, 'Organização aprovada', 'você');
  if (titulo) gravar(i, v, { ...a, titulo, fixos: [...new Set([...(a.fixos || []), 'titulo'])], versao: a.versao + 1, alterado_em: agora }, 'Nome trocado ao organizar', 'você');
  ok({ organizacao: o.id, titulo: titulo ? a.titulo : null, fixos: a.fixos || [] });
}; });

export const apagar = (id) => operar('readwrite', (i, v, ok, t, ap) => {
  const sumir = (x) => { tirar(i, v, x); ap.put({ id: x, em: Date.now(), limpar: true }); };
  sumir(id);
  i.getAll().onsuccess = (e) => { for (const x of e.target.result) if (x.vez_de === id || x.organiza === id || x.organizado?.notas.includes(id) || (x.junto_de === id && x.estado === 'excluido')) sumir(x.id); };
});

// Começar do zero: some tudo daqui na mesma operação. Ficam só os códigos, sem texto, para nada voltar de outro aparelho ou arquivo.
export const zerar = (noGoogle) => operar('readwrite', (i, v, ok, t, ap, es) => {
  i.getAllKeys().onsuccess = (e) => { for (const id of e.target.result) ap.put({ id, em: Date.now(), limpar: true }); i.clear(); v.clear(); ok(e.target.result.length); };
  es.get('config').onsuccess = (e) => { const c = e.target.result?.v; if (!c) return; for (const k of Object.keys(c)) if (k !== 'ia') c[k] = { v: [], em: Math.max(Date.now(), (c[k].em || 0) + 1) }; es.put({ k: 'config', v: c }); };
  if (noGoogle) es.put({ k: 'zerar', v: { copias: true, agenda: true } });
});

const lerTudo = (i, v, ap, f) => { const r = {}; i.getAll().onsuccess = (e) => { r.itens = e.target.result; }; v.getAll().onsuccess = (e) => { r.versoes = e.target.result; }; ap.getAll().onsuccess = (e) => { r.apagados = e.target.result; f(r); }; };
export const tudo = () => operar('readonly', (i, v, ok, t, ap) => lerTudo(i, v, ap, ok));
// "f" decide o que muda olhando os dados do momento; grava tudo, ou nada.
export const fundir = (f) => operar('readwrite', (i, v, ok, t, ap) => lerTudo(i, v, ap, (aqui) => {
  let r;
  try { r = f(aqui); } catch { t.abort(); return; }
  for (const { item, versoes: l } of r.gravar) { i.put(item); v.delete(faixaDe(item.id)); for (const x of l) v.put(x); }
  for (const id of r.apagar || []) tirar(i, v, id);
  for (const a of r.apagados) ap.put(a);
  ok(r);
}));
export const limpou = (ids) => operar('readwrite', (i, v, ok, t, ap) => { for (const id of ids) ap.get(id).onsuccess = (e) => { const { limpar, ...a } = e.target.result || {}; if (limpar) ap.put(a); }; });
export const lerEstado = (k) => operar('readonly', (i, v, ok, t, ap, es) => { es.get(k).onsuccess = (e) => ok(e.target.result?.v ?? null); });
export const gravarEstado = (k, valor) => operar('readwrite', (i, v, ok, t, ap, es) => { if (valor === null) es.delete(k); else es.put({ k, v: valor }); });
// Ajustes que acompanham você em qualquer aparelho. Cada um guarda a hora: vale o mais novo.
export const lerConfig = async () => (await lerEstado('config')) || {};
export const mudarConfig = (k, f) => operar('readwrite', (i, v, ok, t, ap, es) => { es.get('config').onsuccess = (e) => { const c = e.target.result?.v || {}; c[k] = { v: f(c[k]?.v), em: Math.max(Date.now(), (c[k]?.em || 0) + 1) }; es.put({ k: 'config', v: c }); ok(c); }; });
export const juntarConfig = (la) => operar('readwrite', (i, v, ok, t, ap, es) => { es.get('config').onsuccess = (e) => { const c = e.target.result?.v || {}; for (const k of Object.keys(la)) if (la[k]?.em > (c[k]?.em || 0)) c[k] = la[k]; es.put({ k: 'config', v: c }); ok(c); }; });
