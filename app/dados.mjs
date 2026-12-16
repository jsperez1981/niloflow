// Banco no próprio aparelho. Cada mudança grava o item e a versão na mesma operação: ou vão os dois, ou nenhum.
import { proxima } from './tempo.mjs';

let db;
export function abrir(nome = 'niloflow') {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(nome, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('itens', { keyPath: 'id' });
      r.result.createObjectStore('versoes', { keyPath: ['id', 'versao'] });
    };
    r.onsuccess = () => { db = r.result; db.onversionchange = () => db.close(); ok(); };
    r.onerror = () => erro(r.error);
    r.onblocked = () => erro(new Error('Feche as outras abas do Niloflow'));
  });
}

function operar(modo, f) {
  return new Promise((ok, erro) => {
    const t = db.transaction(['itens', 'versoes'], modo, { durability: 'strict' });
    let r;
    t.oncomplete = () => ok(r);
    t.onerror = t.onabort = () => erro(t.error || new Error('Não gravou'));
    f(t.objectStore('itens'), t.objectStore('versoes'), (v) => { r = v; }, t);
  });
}
const faixaDe = (id) => IDBKeyRange.bound([id, 0], [id, Infinity]);
export const novoId = () => crypto.randomUUID();

export const todos = () => operar('readonly', (i, v, ok) => { i.getAll().onsuccess = (e) => ok(e.target.result); });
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
        const vez = { ...a, id: novoId(), versao: 1, estado: 'concluido', recorrencia: null, vez_de: a.id, concluido_em: agora, alterado_em: agora };
        let d = proxima(a.data, a.recorrencia);
        while (d < hoje) d = proxima(d, a.recorrencia);
        gravar(i, v, vez, 'Concluído, uma vez do que se repete', 'você');
        const b = { ...a, data: d, aceitos: [], versao: a.versao + 1, alterado_em: agora };
        gravar(i, v, b, `Vez de ${a.data.slice(8)}/${a.data.slice(5, 7)} concluída`, 'você');
        ok({ item: b, vez: vez.id, data: a.data });
      } else {
        const b = { ...a, estado: 'concluido', concluido_em: agora, versao: a.versao + 1, alterado_em: agora };
        gravar(i, v, b, 'Concluído', 'você');
        ok({ item: b });
      }
    };
  });
}

const tirar = (i, v, id) => { i.delete(id); v.delete(faixaDe(id)); };

export function desfazerConclusao({ item, vez, data }) {
  return operar('readwrite', (i, v, ok, t) => {
    i.get(item.id).onsuccess = (e) => {
      const a = e.target.result;
      if (!a) { t.abort(); return; }
      if (vez) tirar(i, v, vez);
      gravar(i, v, { ...a, ...(vez ? { data } : { estado: 'aberto', concluido_em: null }), versao: a.versao + 1, alterado_em: Date.now() }, 'Conclusão desfeita', 'você');
    };
  });
}

// Sem volta: o item, todas as versões e as vezes já concluídas dele.
export const apagar = (id) => operar('readwrite', (i, v) => {
  tirar(i, v, id);
  i.getAll().onsuccess = (e) => { for (const x of e.target.result) if (x.vez_de === id) tirar(i, v, x.id); };
});
