// Leva e traz os registros do Drive. Baixa só o que mudou, junta, e envia só o arquivo que ficou diferente.
import * as banco from './dados.mjs';
import { lerParte } from './copia.mjs';
import { juntarDrive, reunir, separar } from './juncao.mjs';

// No endereço antigo (GitHub) não há ligação com o Google.
export const NOVO_ENDERECO = 'https://niloflow-api.nilo-fluxo.workers.dev/';
export const disponivel = !location.hostname.endsWith('.github.io');
// situacao: 'parado' (nunca ligou), 'entrar' (a entrada venceu), 'ok', 'enviando', 'offline', 'erro'
export const nuvem = { situacao: 'parado', ate: 0, erro: '', copias: [], revisoes: [], copia: null };
let aoMudar = () => {}, rodando = null, repetir = false, espera = null, tentativas = 0;
const mudar = (m, dados = false) => { Object.assign(nuvem, m); aoMudar(dados); };
const falha = (tipo, msg = '') => Object.assign(new Error(msg || tipo), { tipo });

async function pedir(caminho, op = {}) {
  let r;
  try { r = await fetch(caminho, { ...op, cache: 'no-store', signal: AbortSignal.timeout(45000) }); } catch { throw falha('offline'); }
  if (r.status === 401) throw falha('entrar');
  if (r.status === 409) throw falha('mudou');
  if (!r.ok) throw falha('erro', (await r.json().catch(() => null))?.erro || `Erro ${r.status}`);
  return r;
}
const json = async (c, op) => (await pedir(c, op)).json();
const baixar = async (id) => (await pedir(`/api/arquivo?${new URLSearchParams({ id })}`)).text();
const resumo = async (t) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))), (b) => b.toString(16).padStart(2, '0')).join('');
const enviar = (nome, corpo, esperado, extra = {}) => json(`/api/arquivo?${new URLSearchParams({ nome, esperado, ...extra })}`, { method: 'PUT', body: corpo, headers: { 'content-type': 'application/json' } });
const VAZIA = JSON.stringify({ app: 'niloflow', formato: 1, itens: [], versoes: [], apagados: [] });
const doNome = (l, nome) => l.filter((f) => f.nome === nome);

async function umaVez() {
  const inicio = Date.now(), { arquivos, copias } = await json('/api/drive');
  const est = (await banco.lerEstado('drive')) || { vistos: {}, enviados: {}, ate: 0 };
  const novos = arquivos.filter((f) => est.vistos[f.id] !== f.md5), textos = new Map(await Promise.all(novos.map(async (f) => [f, await baixar(f.id)])));
  let trouxe = false;
  if (novos.length) {
    const la = reunir([...textos.values()].map(lerParte));
    const r = await banco.fundir((aqui) => juntarDrive(aqui, la));
    trouxe = r.gravar.length + r.apagar.length > 0;
    for (const f of novos) est.vistos[f.id] = f.md5;
  }
  const tudo = await banco.tudo(), limpar = tudo.apagados.filter((a) => a.limpar).map((a) => a.id), partes = separar(tudo);
  for (const f of arquivos) if (!partes.has(f.nome)) partes.set(f.nome, VAZIA);
  // Os abertos vão por último: são eles que a conferência automática lê.
  for (const [nome, corpo] of [...partes].sort(([a], [b]) => (a === 'abertos.json') - (b === 'abertos.json'))) {
    const la = doNome(arquivos, nome), md5 = la.map((f) => f.md5).join(','), hash = await resumo(corpo);
    if (!limpar.length && la.length === 1) {
      if (est.enviados[nome]?.hash === hash && est.enviados[nome].md5 === md5) continue;
      if (textos.get(la[0]) === corpo) { est.enviados[nome] = { hash, md5 }; continue; }
    }
    const r = await enviar(nome, corpo, md5, limpar.length ? { novo: 1 } : {});
    est.enviados[nome] = { hash, md5: r.md5 };
    est.vistos[r.id] = r.md5;
    await banco.gravarEstado('drive', est);
  }
  if (limpar.length) await limparCopias(copias, new Set(limpar));
  est.vistos = Object.fromEntries(Object.entries(est.vistos).slice(-60));
  est.ate = inicio;
  await banco.gravarEstado('drive', est);
  if (!copias.length && tudo.itens.length) { const c = await json('/api/copiar', { method: 'POST' }).catch(() => null); if (c?.feita) copias.push({ id: '', dia: c.dia }); }
  return { ate: inicio, copias, trouxe };
}

// "Apagar definitivamente" também tira o item de dentro das cópias diárias.
async function limparCopias(copias, ids) {
  for (const c of copias) {
    for (const f of (await json(`/api/copia?${new URLSearchParams({ id: c.id })}`)).arquivos) {
      const t = await baixar(f.id);
      if (![...ids].some((i) => t.includes(i))) continue;
      const p = lerParte(t), sem = (l) => l.filter((x) => !ids.has(x.id));
      await enviar(f.nome, JSON.stringify({ app: 'niloflow', formato: 1, itens: sem(p.itens), versoes: sem(p.versoes), apagados: p.apagados }), f.md5, { novo: 1, copia: c.id });
    }
  }
  await banco.limpou([...ids]);
}

export function sincronizar() {
  clearTimeout(espera);
  if (!disponivel) return Promise.resolve();
  if (rodando) { repetir = true; return rodando; }
  rodando = (async () => {
    const ligado = nuvem.situacao !== 'parado';
    if (ligado) mudar({ situacao: 'enviando' });
    try {
      let r;
      for (let i = 0; ; i++) { try { r = await umaVez(); break; } catch (e) { if (e.tipo !== 'mudou' || i >= 3) throw e; } }
      tentativas = 0;
      mudar({ situacao: 'ok', erro: '', ate: r.ate, copias: r.copias }, r.trouxe);
    } catch (e) {
      const tipo = e.tipo === 'entrar' ? (nuvem.ate ? 'entrar' : 'parado') : e.tipo === 'offline' ? (nuvem.ate ? 'offline' : 'parado') : 'erro';
      mudar({ situacao: tipo, erro: e.message });
      if (tipo === 'erro' || tipo === 'offline') { tentativas++; agendar(Math.min(60000 * 2 ** (tentativas - 1), 900000)); }
    } finally { rodando = null; }
    if (repetir) { repetir = false; if (nuvem.situacao === 'ok') agendar(500); }
  })();
  return rodando;
}
export function agendar(ms = 2500) {
  if (!disponivel || nuvem.situacao === 'parado') return;
  if (rodando) { repetir = true; return; }
  clearTimeout(espera);
  espera = setTimeout(sincronizar, ms);
}

export async function situacao() {
  if (!disponivel) return;
  try { const s = await json('/api/situacao'); mudar({ revisoes: s.revisoes || [], copia: s.copia }); } catch { /* a tela mostra o que já tem */ }
}
export async function sair() {
  await json('/api/sair', { method: 'POST' });
  await banco.gravarEstado('drive', null);
  mudar({ situacao: 'parado', ate: 0, copias: [], revisoes: [], copia: null });
}
export async function lerCopia(id) {
  const { arquivos } = await json(`/api/copia?${new URLSearchParams({ id })}`);
  if (!arquivos.length) throw falha('erro', 'Esta cópia está vazia.');
  return reunir((await Promise.all(arquivos.map((f) => baixar(f.id)))).map(lerParte));
}
export async function listarCopias() { const r = await json('/api/drive'); mudar({ copias: r.copias }); return r.copias; }

export async function ligar(f) {
  aoMudar = f;
  nuvem.ate = (await banco.lerEstado('drive'))?.ate || 0;
  if (nuvem.ate) nuvem.situacao = 'enviando';
  addEventListener('online', () => sincronizar());
  document.addEventListener('visibilitychange', () => { if (!document.hidden || espera) sincronizar(); });
  sincronizar();
}
