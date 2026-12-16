import { aleatorio, assinar, conferir, sha256 } from './cofre.mjs';
import { conectar, desconectar, ESCOPOS, trocarCodigo } from './google.mjs';
import { revisar } from './revisao.mjs';
import exemplo from './exemplo.mjs';

const DIA = 864e5;
const hojeSP = (t = Date.now()) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const cookie = (nome, valor, s) => `__Host-${nome}=${valor}; Path=/; Max-Age=${s}; Secure; HttpOnly; SameSite=Lax`;
const lerCookie = (req, nome) => (req.headers.get('cookie') || '').split('; ').find((c) => c.startsWith(`__Host-${nome}=`))?.slice(nome.length + 8);
const resp = (corpo, status = 200) => Response.json(corpo, { status, headers: { 'cache-control': 'no-store' } });
const ir = (para, cookies = []) => { const h = new Headers({ location: para, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }); cookies.forEach((c) => h.append('set-cookie', c)); return new Response(null, { status: 302, headers: h }); };

async function entrar(env, url) {
  const estado = aleatorio(), verificador = aleatorio();
  const p = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: `${url.origin}/google/volta`, response_type: 'code', scope: ESCOPOS.join(' '), access_type: 'offline', prompt: 'consent', state: estado, code_challenge: await sha256(verificador), code_challenge_method: 'S256' });
  return ir(`https://accounts.google.com/o/oauth2/v2/auth?${p}`, [cookie('ida', await assinar(env.CHAVE_COFRE, { estado, verificador, ate: Date.now() + 6e5 }), 600)]);
}

async function voltar(env, url, req) {
  const ida = await conferir(env.CHAVE_COFRE, lerCookie(req, 'ida'));
  if (url.searchParams.get('error')) return ir('/?erro=cancelado', [cookie('ida', '', 0)]);
  if (!ida || ida.estado !== url.searchParams.get('state')) return ir('/?erro=expirou', [cookie('ida', '', 0)]);
  try { await trocarCodigo(env, url.searchParams.get('code') || '', ida.verificador, `${url.origin}/google/volta`); }
  catch (e) { return ir(`/?erro=${encodeURIComponent(e.message)}`, [cookie('ida', '', 0)]); }
  return ir('/', [cookie('ida', '', 0), cookie('sessao', await assinar(env.CHAVE_COFRE, { ate: Date.now() + 30 * DIA }), 30 * 86400)]);
}

export async function testarDrive(env) {
  const g = await conectar(env), passos = {};
  const pasta = await g.pasta();
  passos.pasta = 'ok';
  const id = await g.gravar('teste-apagar.json', pasta, { valor: 1 });
  await g.gravar('teste-apagar.json', pasta, { valor: 2 });
  passos.gravar_e_ler = (await g.ler(id)).valor === 2 ? 'ok' : 'falhou';
  const v = await g.versoes(id);
  passos.versoes_antes = v.length;
  for (const x of v.slice(0, -1)) await g.apagarVersao(id, x.id);
  passos.versoes_depois = (await g.versoes(id)).length;
  await g.apagar(id);
  passos.apagar_arquivo = await g.ler(id).then(() => 'falhou', (e) => (e.status === 404 ? 'ok' : 'falhou'));
  await g.gravar('abertos-teste.json', pasta, exemplo);
  passos.registros_de_exemplo = exemplo.registros.length;
  return passos;
}

const doFamily = (c) => c.accessRole === 'owner' && !c.primary && /family|família/i.test(c.summary);

export async function testarAgenda(env) {
  const g = await conectar(env), passos = {};
  const cals = await g.calendarios();
  const pessoal = cals.find((c) => c.primary), family = cals.find(doFamily);
  passos.agenda_pessoal = pessoal ? 'achou' : 'não achou';
  passos.family = family ? 'achou, e é seu' : 'não achou';
  const de = new Date().toISOString(), ate = new Date(Date.now() + 7 * DIA).toISOString();
  if (family) passos.eventos_no_family_em_7_dias = (await g.eventos(family.id, de, ate)).length;
  const dia = hojeSP(Date.now() + DIA), fuso = 'America/Sao_Paulo';
  const ev = await g.criarEvento(pessoal.id, { summary: 'Teste do Niloflow, pode ignorar', start: { dateTime: `${dia}T06:00:00`, timeZone: fuso }, end: { dateTime: `${dia}T06:15:00`, timeZone: fuso }, reminders: { useDefault: false, overrides: [] } });
  try { passos.criar_evento = (await g.verEvento(pessoal.id, ev.id)).status === 'confirmed' ? 'ok, sem alerta' : 'falhou'; }
  finally { await g.apagarEvento(pessoal.id, ev.id); }
  passos.apagar_evento = await g.verEvento(pessoal.id, ev.id).then((e) => (e.status === 'cancelled' ? 'ok' : 'falhou'), (e) => ([404, 410].includes(e.status) ? 'ok' : 'falhou'));
  return passos;
}

// A revisão de verdade: lê os abertos no Drive e a agenda, e grava um painel separado. Não altera registros.
export async function rodarRevisao(env, origem) {
  const inicio = new Date().toISOString();
  let r;
  try {
    const g = await conectar(env), pasta = await g.pasta();
    const id = await g.procurar('abertos-teste.json', pasta);
    if (!id) throw new Error('Faltam os registros de exemplo: rode o teste do Drive');
    const [{ registros }, cals] = await Promise.all([g.ler(id), g.calendarios()]);
    const de = new Date().toISOString(), ate = new Date(Date.now() + 7 * DIA).toISOString();
    const agendas = cals.filter((c) => c.primary || doFamily(c));
    const eventos = (await Promise.all(agendas.map((c) => g.eventos(c.id, de, ate)))).flat();
    const painel = revisar(registros, hojeSP());
    await g.gravar('painel-teste.json', pasta, { feito_em: inicio, painel });
    r = { inicio, origem, ok: true, lidos: registros.length, eventos: eventos.length };
  } catch (e) { r = { inicio, origem, ok: false, erro: e.message }; }
  const hist = (await env.COFRE.get('revisoes', 'json')) || [];
  await env.COFRE.put('revisoes', JSON.stringify([r, ...hist].slice(0, 100)));
  return r;
}

const ACOES = { drive: testarDrive, agenda: testarAgenda, revisao: (env) => rodarRevisao(env, 'botão'), sair: desconectar };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (req.method === 'GET' && url.pathname === '/google/entrar') return await entrar(env, url);
      if (req.method === 'GET' && url.pathname === '/google/volta') return await voltar(env, url, req);
      if (!url.pathname.startsWith('/api/')) return new Response('Não encontrado', { status: 404 });
      const faltam = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'CHAVE_COFRE'].filter((n) => !env[n]);
      if (faltam.length) return resp({ configurar: faltam });
      if (!(await conferir(env.CHAVE_COFRE, lerCookie(req, 'sessao')))) return resp({ entrar: true }, url.pathname === '/api/situacao' ? 200 : 401);
      if (req.method === 'GET' && url.pathname === '/api/situacao') {
        return resp({ conectado: !!(await env.COFRE.get('google')), revisoes: (await env.COFRE.get('revisoes', 'json')) || [] });
      }
      const acao = Object.hasOwn(ACOES, url.pathname.slice(5)) && ACOES[url.pathname.slice(5)];
      if (!acao || req.method !== 'POST' || req.headers.get('origin') !== url.origin) return resp({ erro: 'Pedido recusado' }, 403);
      return resp(await acao(env));
    } catch (e) { return resp({ erro: e.message }, 500); }
  },
  async scheduled(evento, env) { await rodarRevisao(env, evento.cron === '55 2 * * *' ? '23:55' : 'a cada 3 h'); },
};
