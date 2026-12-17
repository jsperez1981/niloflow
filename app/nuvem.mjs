// Leva e traz os registros do Drive. Baixa só o que mudou, junta, e envia só o arquivo que ficou diferente.
import * as banco from './dados.mjs';
import { lerParte } from './copia.mjs';
import { base, comparar, externos, fimDe, lerEvento, planejar, vaiParaAgenda, valeAgenda } from './agenda.mjs';
import { aplicarIA, preparar } from './ia.mjs';
import { compararCom, prepararComparar, prepararOrganizar } from './ideias.mjs';
import { oQueMudou } from './regras.mjs';
import { juntarDrive, reunir, separar } from './juncao.mjs';
import { hoje as dataDeHoje, somar } from './tempo.mjs';

// No endereço antigo (GitHub) não há ligação com o Google.
export const NOVO_ENDERECO = 'https://niloflow-api.nilo-fluxo.workers.dev/';
export const disponivel = !location.hostname.endsWith('.github.io');
// situacao: 'parado' (nunca ligou), 'entrar' (a entrada venceu), 'ok', 'enviando', 'offline', 'erro'
export const nuvem = { situacao: 'parado', ate: 0, erro: '', copias: [], revisoes: [], copia: null, eventos: [], avisos: [], agendaAte: 0, agendaErro: '', novidade: '', zerando: false, config: {}, ia: { volta: 0, erro: '' } };
let aoMudar = () => {}, rodando = null, repetir = false, espera = null, tentativas = 0;
const mudar = (m, dados = false) => { Object.assign(nuvem, m); aoMudar(dados); };
const falha = (tipo, msg = '') => Object.assign(new Error(msg || tipo), { tipo });

async function pedir(caminho, op = {}) {
  let r;
  try { r = await fetch(caminho, { ...op, cache: 'no-store', signal: AbortSignal.timeout(45000) }); } catch { throw falha('offline'); }
  if (r.status === 401) throw falha('entrar');
  if (r.status === 409) throw falha('mudou');
  if (r.status === 429) throw falha('cota');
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
  // Começar do zero: as cópias diárias somem antes de o resto seguir. Se cair no meio, continua daqui.
  const z = await banco.lerEstado('zerar');
  if (z?.copias) { await json('/api/zerar', { method: 'POST' }); await banco.gravarEstado('zerar', { ...z, copias: false }); }
  const inicio = Date.now(), { arquivos, copias, outros } = await json('/api/drive');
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
  const daIA = await ajustes(outros || [], est, limpar);
  if (limpar.length) await limparCopias(copias, new Set(limpar));
  est.vistos = Object.fromEntries(Object.entries(est.vistos).slice(-60));
  est.ate = inicio;
  await banco.gravarEstado('drive', est);
  if (!copias.length && tudo.itens.length) { const c = await json('/api/copiar', { method: 'POST' }).catch(() => null); if (c?.feita) copias.push({ id: '', dia: c.dia }); }
  return { ate: inicio, copias, trouxe: trouxe || daIA, daIA };
}

// Ajustes do app (nomes, regras) e o que a IA deixou pronto com o app fechado.
const CHAVES = { ia: (v) => typeof v === 'boolean', pessoas: textos, regras: textos, negadas: textos, recusadas: textos, propostas: (v) => Array.isArray(v) && v.length <= 10 && v.every((p) => ['quando', 'campo', 'valor'].every((k) => typeof p?.[k] === 'string')), correcoes: (v) => Array.isArray(v) && v.length <= 100 && v.every((c) => typeof c?.frase === 'string' && typeof c.id === 'string' && Number.isFinite(c.em)) };
function textos(v) { return Array.isArray(v) && v.length <= 200 && v.every((t) => typeof t === 'string' && t.length <= 300); }
async function ajustes(outros, est, limpar) {
  const a = doNome(outros, 'ajustes.json'), i = doNome(outros, 'ia.json');
  for (const f of a) if (est.vistos[f.id] !== f.md5) {
    let la = {};
    try { la = JSON.parse(await baixar(f.id)); } catch (e) { if (e.tipo) throw e; }
    await banco.juntarConfig(Object.fromEntries(Object.entries(la).filter(([k, x]) => Object.hasOwn(CHAVES, k) && Number.isFinite(x?.em) && CHAVES[k](x.v))));
    est.vistos[f.id] = f.md5;
  }
  let mudou = false;
  for (const f of i) if (est.vistos[f.id] !== f.md5) {
    let pronto = {};
    try { pronto = JSON.parse(await baixar(f.id)); } catch (e) { if (e.tipo) throw e; }
    for (const [id, r] of Object.entries(pronto.itens || {})) mudou = (await aplicarResposta(id, r)) || mudou;
    if (CHAVES.propostas(pronto.regras) && pronto.regras.length) { await banco.mudarConfig('propostas', (p = []) => [...p, ...pronto.regras].slice(-6)); mudou = true; }
    // Já está no app: o arquivo volta a ficar vazio.
    const r = await enviar('ia.json', '{}', i.map((x) => x.md5).join(','), { novo: 1 });
    est.vistos[r.id] = r.md5;
  }
  if (limpar.length) await banco.mudarConfig('correcoes', (c = []) => c.filter((x) => !limpar.includes(x.id)));
  const config = await banco.lerConfig();
  const corpo = JSON.stringify(Object.fromEntries(Object.keys(config).sort().map((k) => [k, config[k]]))), hash = await resumo(corpo), md5 = a.map((x) => x.md5).join(',');
  if (corpo !== '{}' && (limpar.length || est.enviados['ajustes.json']?.hash !== hash || est.enviados['ajustes.json'].md5 !== md5)) {
    const r = await enviar('ajustes.json', corpo, md5, limpar.length ? { novo: 1 } : {});
    est.enviados['ajustes.json'] = { hash, md5: r.md5 };
    est.vistos[r.id] = r.md5;
  }
  nuvem.config = config;
  return mudou;
}
async function aplicarResposta(id, r) {
  const x = await banco.um(id);
  if (!x || x.ia !== 'fila' || x.estado !== 'aberto' || !Array.isArray(r?.partes)) return false;
  await banco.alterar(id, (a) => aplicarIA(a, r), (a, b) => (b.dividir && !a.dividir ? 'Percebi mais de um pedido' : b.juntar && !a.juntar ? 'Parece parte de outra anotação' : oQueMudou(a, b, dataDeHoje()).replace('Sem mudança nos dados', 'Conferido')), 'a IA');
  return true;
}
const pedirIA = (c, corpo) => json(c, { method: 'POST', body: JSON.stringify(corpo), headers: { 'content-type': 'application/json' } });
// A cota grátis vira à meia-noite de Londres, 21:00 em São Paulo.
const pausa = (e) => (e.tipo === 'cota' ? { volta: Math.ceil(Date.now() / 864e5) * 864e5, erro: 'cota' } : { volta: Date.now() + 600000, erro: e.message });
// Só quando você toca em "Organizar". Nada é gravado aqui.
export async function organizar(titulo, notas) {
  const p = prepararOrganizar({ titulo, notas, pessoas: nuvem.config.pessoas?.v ?? [] });
  let r;
  try { r = await pedirIA('/api/organizar', p.envio); } catch (e) { if (e.tipo === 'cota') nuvem.ia = pausa(e); throw e; }
  const lido = p.ler(r);
  if (!lido) throw falha('erro', 'A IA não conseguiu organizar sem perder nada.');
  return lido;
}
// A fila da IA, com o app aberto. Se a cota acabar, espera até as 21:00.
async function usarIA() {
  const v = (k, p) => nuvem.config[k]?.v ?? p;
  if (!v('ia', true) || Date.now() < nuvem.ia.volta) return false;
  let { itens } = await banco.tudo();
  const abertos = itens.filter((x) => x.estado === 'aberto'), unicos = (k) => [...new Set(abertos.map((x) => x[k]).filter(Boolean))].slice(0, 100);
  let fez = false;
  for (const x of abertos.filter((i) => i.ia === 'fila' && i.frase).slice(0, 10)) {
    const p = preparar({ frase: x.frase, categorias: unicos('categoria'), assuntos: unicos('assunto'), regras: v('regras', []), pessoas: v('pessoas', []) });
    try {
      const r = await pedirIA('/api/ia', p.envio);
      const lido = p.ler(r), com = lido ? compararCom(x, lido, itens) : [];
      if (com.length) { const c = await pedirIA('/api/comparar', prepararComparar({ frase: x.frase, titulos: com.map((i) => i.titulo), pessoas: v('pessoas', []) })); lido.junto = com[c.numero - 1]?.id; }
      fez = (await aplicarResposta(x.id, lido)) || fez;
      itens = await banco.todos();
      nuvem.ia = { volta: 0, erro: '' };
    } catch (e) {
      if (e.tipo === 'entrar' || e.tipo === 'offline') throw e;
      nuvem.ia = pausa(e);
      break;
    }
  }
  return fez;
}

// Depois do Drive, a agenda. Só age no que é do app; o que mudou por fora vira pergunta.
const escrever = (x, cal, id) => json(`/api/evento?${new URLSearchParams({ cal, id })}`, { method: 'PUT', body: JSON.stringify({ titulo: x.titulo, de: `${x.data}T${x.hora}`, ate: fimDe(x), item: x.id, base: base(x) }), headers: { 'content-type': 'application/json' } });
async function conferirAgenda() {
  const hoje = dataDeHoje(), bruto = await json(`/api/agenda?${new URLSearchParams({ de: hoje, ate: somar(hoje, 90) })}`);
  const eventos = Object.entries(bruto).flatMap(([cal, l]) => l.map((e) => lerEvento(e, cal)));
  const { itens, apagados } = await banco.tudo(), p = planejar({ itens, apagados, eventos, hoje });
  // Não está na lista: ou nunca foi enviado, ou foi apagado ou levado para o passado no Google.
  for (const { x, id, cal } of p.procurar) {
    const { evento } = await json(`/api/evento?${new URLSearchParams({ cal, id })}`);
    if (!evento || (evento.cancelado && evento.base === 'tirado-pelo-app')) p.gravar.push({ x, id, cal });
    else if (evento.cancelado) p.avisos.push({ tipo: 'sumiu', item: x.id, cal, evento: { id } });
    else comparar(p, x, lerEvento(evento, cal));
  }
  const mudaram = [];
  for (const { x, cal, evento } of p.aceitar) {
    const agora = await banco.um(x.id);
    if (agora?.versao !== x.versao) { repetir = true; continue; }
    const y = await banco.alterar(x.id, (a) => ({ ...valeAgenda(a, evento), fixos: [...new Set([...(a.fixos || []), 'titulo', 'data', 'hora', 'duracao_min'])] }), (a, b) => oQueMudou(a, b, hoje), 'a agenda');
    mudaram.push(y.titulo);
    repetir = true; // a versão nova também vai para o Drive
    await json(`/api/evento?${new URLSearchParams({ cal, id: evento.id })}`, { method: 'PUT', body: JSON.stringify({ soBase: true, base: base(y) }), headers: { 'content-type': 'application/json' } });
  }
  for (const { id, cal } of p.apagar) await json(`/api/evento?${new URLSearchParams({ cal, id })}`, { method: 'DELETE' });
  for (const { x, id, cal } of p.gravar) {
    if (!bruto[cal]) throw falha('erro', `Não achei a agenda ${cal === 'family' ? 'Family' : 'pessoal'}`);
    // O item pode ter mudado enquanto a conferência rodava.
    const agora = await banco.um(x.id);
    if (agora && agora.versao === x.versao && vaiParaAgenda(agora, hoje)) await escrever(x, cal, id); else repetir = true;
  }
  // Começar do zero também tira os eventos antigos que o app criou. Os seus nunca entram nesta lista.
  const zerou = !!(await banco.lerEstado('zerar'));
  if (zerou) {
    const sumiu = new Set(apagados.map((a) => a.id));
    for (const { id, cal, item } of await json('/api/agenda/app')) if (sumiu.has(item)) await json(`/api/evento?${new URLSearchParams({ cal, id })}`, { method: 'DELETE' });
    await banco.gravarEstado('zerar', null);
    nuvem.zerando = false;
  }
  const r = { eventos: externos(eventos), avisos: p.avisos, agendaAte: Date.now(), agendaErro: '' };
  await banco.gravarEstado('agenda', r);
  return { ...r, zerou, novidade: mudaram.length === 1 ? `${mudaram[0]} mudou na agenda. Atualizei aqui` : mudaram.length ? `${mudaram.length} compromissos mudaram na agenda. Atualizei aqui` : '' };
}
// A resposta a "mudou na agenda" ou "sumiu da agenda", quando vale o que está no app.
export async function valeApp(aviso) {
  const x = await banco.um(aviso.item);
  if (x) await escrever(x, aviso.cal, aviso.evento.id);
  await tirarAviso(aviso);
}
export async function tirarAviso(aviso) {
  mudar({ avisos: nuvem.avisos.filter((a) => a.item !== aviso.item) });
  await banco.gravarEstado('agenda', { eventos: nuvem.eventos, avisos: nuvem.avisos, agendaAte: nuvem.agendaAte, agendaErro: nuvem.agendaErro });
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

// Só começa com tudo em dia, para não sobrar no Google algo que este iPhone ainda não viu.
export async function zerar() {
  const google = nuvem.ate > 0;
  if (google) {
    await sincronizar();
    if (rodando) await rodando;
    if (nuvem.situacao !== 'ok' || nuvem.agendaErro) throw falha('erro', nuvem.situacao === 'entrar' ? 'Entre no Google de novo, em Ajustes, antes de apagar.' : 'Não consegui falar com o Google agora. Nada foi apagado.');
  }
  const n = await banco.zerar(google);
  nuvem.config = await banco.lerConfig();
  if (!google) return { n, completo: true };
  mudar({ zerando: true, avisos: [] }, true);
  for (let i = 0; i < 3 && nuvem.zerando; i++) await sincronizar();
  return { n, completo: !nuvem.zerando };
}

export function sincronizar() {
  clearTimeout(espera);
  if (!disponivel) return Promise.resolve();
  if (rodando) { repetir = true; return rodando; }
  rodando = (async () => {
    let repetirDepois = false;
    const ligado = nuvem.situacao !== 'parado';
    if (ligado) mudar({ situacao: 'enviando' });
    try {
      let r;
      for (let i = 0; ; i++) { try { r = await umaVez(); break; } catch (e) { if (e.tipo !== 'mudou' || i >= 3) throw e; } }
      tentativas = 0;
      if (r.daIA) repetir = true; // o que a IA tratou com o app fechado volta logo para o Drive
      mudar({ situacao: 'ok', erro: '', ate: r.ate, copias: r.copias }, r.trouxe);
      try { if (await usarIA()) { repetir = true; mudar({}, true); } else mudar({}); } catch (e) { if (e.tipo === 'entrar') throw e; }
      const antes = JSON.stringify([nuvem.eventos, nuvem.avisos]);
      try { const { zerou, ...a } = await conferirAgenda(); mudar(a, zerou || !!a.novidade || JSON.stringify([a.eventos, a.avisos]) !== antes); } catch (e) { if (e.tipo === 'entrar') throw e; mudar({ agendaErro: e.tipo === 'offline' ? 'sem internet' : e.message }); if (e.tipo !== 'offline') repetirDepois = true; }
    } catch (e) {
      const tipo = e.tipo === 'entrar' ? (nuvem.ate ? 'entrar' : 'parado') : e.tipo === 'offline' ? (nuvem.ate ? 'offline' : 'parado') : 'erro';
      mudar({ situacao: tipo, erro: e.message });
      if (tipo === 'erro' || tipo === 'offline') { tentativas++; agendar(Math.min(60000 * 2 ** (tentativas - 1), 900000)); }
    } finally { rodando = null; }
    if (repetir) { repetir = false; if (nuvem.situacao === 'ok') agendar(500); } else if (repetirDepois) agendar(300000);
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
  await banco.gravarEstado('agenda', null);
  mudar({ situacao: 'parado', ate: 0, copias: [], revisoes: [], copia: null, eventos: [], avisos: [], agendaAte: 0, agendaErro: '' }, true);
}
export async function lerCopia(id) {
  const { arquivos } = await json(`/api/copia?${new URLSearchParams({ id })}`);
  if (!arquivos.length) throw falha('erro', 'Esta cópia está vazia.');
  return reunir((await Promise.all(arquivos.map((f) => baixar(f.id)))).map(lerParte));
}
export async function configurar(k, f) { nuvem.config = await banco.mudarConfig(k, f); agendar(); }
export async function listarCopias() { const r = await json('/api/drive'); mudar({ copias: r.copias }); return r.copias; }

export async function ligar(f) {
  aoMudar = f;
  nuvem.ate = (await banco.lerEstado('drive'))?.ate || 0;
  nuvem.config = await banco.lerConfig();
  nuvem.zerando = !!(await banco.lerEstado('zerar'));
  if (nuvem.ate) nuvem.situacao = 'enviando';
  Object.assign(nuvem, await banco.lerEstado('agenda'));
  if (nuvem.eventos.length || nuvem.avisos.length) aoMudar(true);
  addEventListener('online', () => sincronizar());
  document.addEventListener('visibilitychange', () => { if (!document.hidden || espera) sincronizar(); });
  sincronizar();
}
