// Gemma na Cloudflare. Recebe o texto já sem nomes e devolve só o que passou na conferência.
import { conferirRegistro, conferirRegras, lerJson, pedidoRegistro, pedidoRegras, preparar } from '../../app/ia.mjs';
import { esconder } from '../../app/privacidade.mjs';

const MODELO = '@cf/google/gemma-4-26b-a4b-it';
const falha = (m, o = {}) => Object.assign(new Error(m), o);

async function perguntar(env, messages) {
  let r;
  try { r = await env.AI.run(MODELO, { messages, temperature: 0, max_completion_tokens: 1500, chat_template_kwargs: { enable_thinking: false } }); } catch (e) {
    if (/4006|neurons|daily free/i.test(String(e?.message ?? e))) throw falha('A cota grátis de hoje acabou', { status: 429 });
    throw falha('A IA não respondeu', { status: 502 });
  }
  const j = lerJson(r?.choices?.[0]?.message?.content ?? r?.response);
  if (!j) throw falha('A IA respondeu fora do formato', { status: 502 });
  return j;
}
const lista = (v, n, max) => Array.isArray(v) && v.length <= n && v.every((t) => typeof t === 'string' && t.length <= max);
export async function registro(env, p) {
  if (typeof p?.frase !== 'string' || !p.frase.trim() || p.frase.length > 2100 || !lista(p.categorias, 100, 200) || !lista(p.assuntos, 100, 60) || !lista(p.regras, 60, 300)) throw falha('Pedido inválido', { status: 400 });
  const r = conferirRegistro(await perguntar(env, pedidoRegistro(p)), p);
  if (!r) throw falha('A IA respondeu fora do formato', { status: 502 });
  return r;
}

const POR_VEZ = 8;
const vale = (c, k, padrao) => c?.[k]?.v ?? padrao;
// Com o app fechado: trata os registros que ficaram na fila. O resultado espera no Drive até o app abrir.
export async function tratarFila(env, arquivos, domingo) {
  const { outros } = await arquivos.situacao(), ler = async (nome) => { const f = outros.find((o) => o.nome === nome); return f ? JSON.parse((await (await arquivos.baixar(f.id)).text()) || '{}') : {}; };
  const abertos = await arquivos.abertos(), config = await ler('ajustes.json'), pronto = await ler('ia.json'), r = { lidos: abertos.length, tratados: 0 };
  if (!vale(config, 'ia', true)) return r;
  const saida = { itens: { ...pronto.itens }, regras: pronto.regras || [] };
  const categorias = [...new Set(abertos.map((x) => x.categoria).filter(Boolean))], assuntos = [...new Set(abertos.map((x) => x.assunto).filter(Boolean))], regras = vale(config, 'regras', []), pessoas = vale(config, 'pessoas', []);
  try {
    for (const x of abertos.filter((i) => i.ia === 'fila' && i.frase && !saida.itens[i.id]).slice(0, POR_VEZ)) {
      const p = preparar({ frase: x.frase, categorias, assuntos, regras, pessoas });
      saida.itens[x.id] = p.ler(await registro(env, p.envio)) || { partes: [], tipo: null, categoria: null, assunto: null };
      r.tratados++;
    }
    const correcoes = vale(config, 'correcoes', []).filter((c) => c.em > Date.now() - 8 * 864e5).slice(-40);
    if (domingo && correcoes.length >= 2) {
      const e = esconder(correcoes.map((c) => c.frase), pessoas, categorias);
      const novas = conferirRegras(await perguntar(env, pedidoRegras({ correcoes: correcoes.map((c, i) => ({ ...c, frase: e.textos[i].slice(0, 300) })), categorias, regras: [...regras, ...vale(config, 'negadas', [])] })), { categorias, regras: [...regras, ...vale(config, 'negadas', [])] });
      saida.regras = [...saida.regras, ...novas].slice(0, 3);
      r.regras = novas.length;
    }
  } catch (e) { r.aviso = e.message; }
  if (r.tratados || r.regras) await arquivos.gravar({ nome: 'ia.json', corpo: new TextEncoder().encode(JSON.stringify(saida)), esperado: null });
  return r;
}
