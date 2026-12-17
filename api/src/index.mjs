import { CAL, EVENTO } from './agenda.mjs';
import { comparar, organizar, registro, tratarFila } from './ia.mjs';
import { ID, LIMITE, NOME, OUTRO } from './drive.mjs';
import { aleatorio, assinar, conferir, sha256 } from './cofre.mjs';
import { conectar, desconectar, ESCOPOS, trocarCodigo } from './google.mjs';

const DIA = 864e5;
const hojeSP = (t = Date.now()) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const cookie = (nome, valor, s) => `__Host-${nome}=${valor}; Path=/; Max-Age=${s}; Secure; HttpOnly; SameSite=Lax`;
const lerCookie = (req, nome) => (req.headers.get('cookie') || '').split('; ').find((c) => c.startsWith(`__Host-${nome}=`))?.slice(nome.length + 8);
const resp = (corpo, status = 200) => Response.json(corpo, { status, headers: { 'cache-control': 'no-store' } });
const ir = (para, cookies = []) => { const h = new Headers({ location: para, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }); cookies.forEach((c) => h.append('set-cookie', c)); return new Response(null, { status: 302, headers: h }); };

const VALE = 90;
const sessaoNova = async (env) => cookie('sessao', await assinar(env.CHAVE_COFRE, { em: Date.now(), ate: Date.now() + VALE * DIA }), VALE * 86400);
async function sessao(env, req) {
  const s = await conferir(env.CHAVE_COFRE, lerCookie(req, 'sessao'));
  if (!s) return null;
  return (s.em || 0) >= Number(await env.COFRE.get('sessoes_desde') || 0) ? s : null;
}

async function entrar(env, url) {
  const estado = aleatorio(), verificador = aleatorio();
  const p = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: `${url.origin}/google/volta`, response_type: 'code', scope: ESCOPOS.join(' '), access_type: 'offline', prompt: 'consent', state: estado, code_challenge: await sha256(verificador), code_challenge_method: 'S256' });
  return ir(`https://accounts.google.com/o/oauth2/v2/auth?${p}`, [cookie('ida', await assinar(env.CHAVE_COFRE, { estado, verificador, ate: Date.now() + 6e5 }), 600)]);
}

async function voltar(env, url, req) {
  const ida = await conferir(env.CHAVE_COFRE, lerCookie(req, 'ida'));
  if (url.searchParams.get('error')) return ir('/#/ajustes/cancelado', [cookie('ida', '', 0)]);
  if (!ida || ida.estado !== url.searchParams.get('state')) return ir('/#/ajustes/expirou', [cookie('ida', '', 0)]);
  try { await trocarCodigo(env, url.searchParams.get('code') || '', ida.verificador, `${url.origin}/google/volta`); }
  catch (e) { return ir(`/#/ajustes/${e.codigo || (/permissão/.test(e.message) ? 'permissao' : 'google')}`, [cookie('ida', '', 0)]); }
  return ir('/#/ajustes/ligado', [cookie('ida', '', 0), await sessaoNova(env)]);
}

// Todo dia às 23:55. Se essa falhar, a próxima conferência do dia seguinte tenta de novo.
async function copiaDoDia(env, noite) {
  let r;
  try {
    const { arquivos } = await conectar(env), hoje = hojeSP();
    if (!noite) { const u = await arquivos.ultimaCopia(); if (!u || u >= hojeSP(Date.now() - DIA)) return; }
    r = { em: Date.now(), ok: true, ...await arquivos.copiar(hoje) };
  } catch (e) { r = { em: Date.now(), ok: false, erro: e.message }; }
  await env.COFRE.put('copia', JSON.stringify(r));
}

// Com o app fechado: lê os abertos, trata a fila da IA e, no domingo à noite, estuda as correções. Nunca muda um registro.
export async function conferir23(env, origem, domingo = false) {
  const inicio = new Date().toISOString();
  let r;
  try { r = { inicio, origem, ok: true, ...await tratarFila(env, (await conectar(env)).arquivos, domingo) }; } catch (e) { r = { inicio, origem, ok: false, erro: e.message }; }
  const hist = (await env.COFRE.get('revisoes', 'json')) || [];
  await env.COFRE.put('revisoes', JSON.stringify([r, ...hist].slice(0, 100)));
  return r;
}

const ler = async (env) => (await conectar(env)).arquivos;
const ROTAS = {
  'GET /api/drive': async (env) => resp(await (await ler(env)).situacao()),
  'GET /api/copia': async (env, url) => resp({ arquivos: await (await ler(env)).copia(idDe(url, 'id')) }),
  'GET /api/arquivo': async (env, url) => new Response((await (await ler(env)).baixar(idDe(url, 'id'))).body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'content-disposition': 'attachment' } }),
  async 'PUT /api/arquivo'(env, url, req) {
    const nome = url.searchParams.get('nome'), corpo = await req.arrayBuffer();
    if (!(NOME.test(nome || '') || (OUTRO.test(nome || '') && !url.searchParams.has('copia'))) || !corpo.byteLength) throw Object.assign(new Error('Pedido inválido'), { status: 400 });
    if (corpo.byteLength > LIMITE) throw Object.assign(new Error('Arquivo grande demais'), { status: 413 });
    return resp(await (await ler(env)).gravar({ nome, corpo, esperado: url.searchParams.get('esperado') || '', novo: url.searchParams.has('novo'), copia: url.searchParams.has('copia') ? idDe(url, 'copia') : null }));
  },
  'POST /api/ia': async (env, url, req) => resp(await registro(env, await req.json().catch(() => null))),
  'POST /api/comparar': async (env, url, req) => resp(await comparar(env, await req.json().catch(() => null))),
  'POST /api/organizar': async (env, url, req) => resp(await organizar(env, await req.json().catch(() => null))),
  'POST /api/copiar': async (env) => resp(await (await ler(env)).copiar(hojeSP())),
  'POST /api/zerar': async (env) => { const r = await (await ler(env)).zerar(); await env.COFRE.delete('copia'); return resp(r); },
  'GET /api/agenda/app': async (env) => resp(await (await conectar(env)).agenda.doApp()),
  'GET /api/agenda': async (env, url) => resp(await (await conectar(env)).agenda.ler(url.searchParams.get('de') || '', url.searchParams.get('ate') || '')),
  'GET /api/evento': async (env, url) => resp(await (await conectar(env)).agenda.ver(...eventoDe(url))),
  'PUT /api/evento': async (env, url, req) => { const [cal, id] = eventoDe(url), corpo = await req.json().catch(() => ({})); return resp(await (await conectar(env)).agenda.gravar(cal, id, corpo || {})); },
  'DELETE /api/evento': async (env, url) => resp(await (await conectar(env)).agenda.apagar(...eventoDe(url))),
  async 'POST /api/sair'(env) { const r = resp(await desconectar(env)); r.headers.append('set-cookie', cookie('sessao', '', 0)); return r; },
};
function eventoDe(url) {
  const cal = url.searchParams.get('cal') || '', id = url.searchParams.get('id') || '';
  if (!CAL.test(cal) || !EVENTO.test(id)) throw Object.assign(new Error('Pedido inválido'), { status: 400 });
  return [cal, id];
}
function idDe(url, campo) {
  const id = url.searchParams.get(campo) || '';
  if (!ID.test(id)) throw Object.assign(new Error('Pedido inválido'), { status: 400 });
  return id;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (req.method === 'GET' && url.pathname === '/google/entrar') return await entrar(env, url);
      if (req.method === 'GET' && url.pathname === '/google/volta') return await voltar(env, url, req);
      if (!url.pathname.startsWith('/api/')) return new Response('Não encontrado', { status: 404 });
      const faltam = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'CHAVE_COFRE'].filter((n) => !env[n]);
      if (faltam.length) return resp({ configurar: faltam }, 503);
      const s = await sessao(env, req);
      if (!s) return resp({ entrar: true }, 401);
      if (req.method === 'GET' && url.pathname === '/api/situacao') {
        const [google, revisoes, copia] = await Promise.all([env.COFRE.get('google'), env.COFRE.get('revisoes', 'json'), env.COFRE.get('copia', 'json')]);
        const r = resp({ conectado: !!google, revisoes: (revisoes || []).slice(0, 10), copia });
        // Usando o app, a entrada se renova sozinha.
        if (s.ate - Date.now() < (VALE - 1) * DIA) r.headers.append('set-cookie', await sessaoNova(env));
        return r;
      }
      const chave = `${req.method} ${url.pathname}`;
      if (!Object.hasOwn(ROTAS, chave)) return resp({ erro: 'Não encontrado' }, 404);
      if (req.method !== 'GET' && req.headers.get('origin') !== url.origin) return resp({ erro: 'Pedido recusado' }, 403);
      return await ROTAS[chave](env, url, req);
    } catch (e) { return e.codigo === 'entrar' ? resp({ entrar: true }, 401) : resp({ erro: e.message }, [400, 404, 409, 413, 429].includes(e.status) ? e.status : 502); }
  },
  async scheduled(evento, env) {
    const noite = evento.cron === '55 2 * * *';
    await conferir23(env, noite ? '23:55' : 'a cada 3 h', noite && new Date(`${hojeSP(evento.scheduledTime)}T12:00:00Z`).getUTCDay() === 0);
    await copiaDoDia(env, noite);
  },
};
