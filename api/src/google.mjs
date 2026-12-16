import { abrir, fechar, resumo } from './cofre.mjs';
import { drive } from './drive.mjs';

const G = 'https://www.googleapis.com/auth/';
// O mínimo: arquivos criados pelo app, eventos dos calendários da própria pessoa e a lista de calendários.
export const ESCOPOS = [`${G}drive.file`, `${G}calendar.events.owned`, `${G}calendar.calendarlist.readonly`];
const DRIVE = 'https://www.googleapis.com/drive/v3', ENVIO = 'https://www.googleapis.com/upload/drive/v3', AGENDA = 'https://www.googleapis.com/calendar/v3';
const token = (campos) => fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams(campos) });

async function quem(env, acesso) {
  const r = await fetch(`${DRIVE}/about?fields=user(permissionId)`, { headers: { authorization: `Bearer ${acesso}` } });
  const id = r.ok && (await r.json()).user?.permissionId;
  if (!id) throw new Error('O Google não disse qual é a conta');
  return resumo(env.CHAVE_COFRE, `dono:${id}`);
}
// A conta que já estava ligada antes desta trava vira a dona.
async function donoAtual(env) {
  const dono = await env.COFRE.get('dono');
  if (dono) return dono;
  const guardado = await env.COFRE.get('google');
  if (!guardado) return null;
  const eu = await quem(env, await acessar(env, guardado));
  await env.COFRE.put('dono', eu);
  return eu;
}

// A chave curta do Google vale 1 hora. Guardada só na memória, evita pedir outra a cada toque.
let memoria = null;
async function acessar(env, guardado) {
  if (memoria?.de === guardado && memoria.ate > Date.now()) return memoria.token;
  const { refresh } = await abrir(env.CHAVE_COFRE, guardado);
  const r = await token({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: refresh, grant_type: 'refresh_token' });
  const t = await r.json();
  if (!r.ok) throw Object.assign(new Error(`Google recusou a renovação: ${t.error}`), t.error === 'invalid_grant' ? { codigo: 'entrar' } : {});
  memoria = { de: guardado, token: t.access_token, ate: Date.now() + (Math.max(120, t.expires_in || 3600) - 100) * 1000 };
  return t.access_token;
}

export async function trocarCodigo(env, code, verificador, volta) {
  const r = await token({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, code, code_verifier: verificador, redirect_uri: volta, grant_type: 'authorization_code' });
  const t = await r.json();
  if (!r.ok) throw new Error(`Google recusou a entrada: ${t.error}`);
  if (!t.refresh_token) throw new Error('O Google não entregou a autorização permanente');
  const dados = (t.scope || '').split(' ');
  if (ESCOPOS.some((e) => !dados.includes(e))) throw new Error('Faltou marcar alguma permissão na tela do Google');
  // Só a conta dona entra. Sem isto, outra pessoa poderia ligar o app ao Drive dela.
  const eu = await quem(env, t.access_token), dono = await donoAtual(env);
  if (dono && dono !== eu) {
    await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: t.refresh_token }) }).catch(() => {});
    throw Object.assign(new Error('Esta conta do Google não é a dona deste Niloflow'), { codigo: 'outra-conta' });
  }
  if (!dono) await env.COFRE.put('dono', eu);
  await env.COFRE.put('google', await fechar(env.CHAVE_COFRE, { refresh: t.refresh_token, desde: new Date().toISOString() }));
}

export async function conectar(env) {
  const guardado = await env.COFRE.get('google');
  if (!guardado) throw Object.assign(new Error('Ainda não conectado ao Google'), { codigo: 'entrar' });
  const acesso = await acessar(env, guardado);
  const api = async (url, op = {}, cru = false) => {
    const x = await fetch(url, { ...op, headers: { authorization: `Bearer ${acesso}`, ...op.headers } });
    if (!x.ok) { if (x.status === 401) memoria = null; const e = new Error(`Google respondeu ${x.status} em ${new URL(url).pathname.split('/').slice(1, 4).join('/')}`); e.status = x.status; throw e; }
    return cru ? x : x.status === 204 ? null : x.json();
  };
  const json = (method, corpo) => ({ method, body: JSON.stringify(corpo), headers: { 'content-type': 'application/json' } });
  const q = (o) => new URLSearchParams(o);
  return {
    arquivos: drive(api, env.COFRE),
    procurar: async (nome, pasta, tipo) => (await api(`${DRIVE}/files?${q({ q: `name='${nome}' and trashed=false${pasta ? ` and '${pasta}' in parents` : ''}${tipo ? ` and mimeType='${tipo}'` : ''}`, fields: 'files(id)', pageSize: 1 })}`)).files[0]?.id,
    async pasta() {
      const tipo = 'application/vnd.google-apps.folder';
      return (await this.procurar('Niloflow', null, tipo)) || (await api(`${DRIVE}/files?fields=id`, json('POST', { name: 'Niloflow', mimeType: tipo }))).id;
    },
    async gravar(nome, pasta, conteudo) {
      const id = (await this.procurar(nome, pasta)) || (await api(`${DRIVE}/files?fields=id`, json('POST', { name: nome, parents: [pasta], mimeType: 'application/json' }))).id;
      await api(`${ENVIO}/files/${id}?uploadType=media&fields=id`, { method: 'PATCH', body: JSON.stringify(conteudo), headers: { 'content-type': 'application/json' } });
      return id;
    },
    ler: (id) => api(`${DRIVE}/files/${id}?alt=media`),
    apagar: (id) => api(`${DRIVE}/files/${id}`, { method: 'DELETE' }),
    calendarios: async () => (await api(`${AGENDA}/users/me/calendarList?fields=items(id,summary,primary,accessRole)`)).items || [],
    eventos: async (cal, de, ate) => (await api(`${AGENDA}/calendars/${encodeURIComponent(cal)}/events?${q({ timeMin: de, timeMax: ate, singleEvents: true, orderBy: 'startTime', maxResults: 250, fields: 'items(id,start,end,status,transparency)' })}`)).items || [],
    criarEvento: (cal, ev) => api(`${AGENDA}/calendars/${encodeURIComponent(cal)}/events?sendUpdates=none`, json('POST', ev)),
    verEvento: (cal, id) => api(`${AGENDA}/calendars/${encodeURIComponent(cal)}/events/${id}`),
    apagarEvento: (cal, id) => api(`${AGENDA}/calendars/${encodeURIComponent(cal)}/events/${id}?sendUpdates=none`, { method: 'DELETE' }),
  };
}

export async function desconectar(env) {
  const guardado = await env.COFRE.get('google');
  let revogado = true;
  if (guardado) {
    try {
      const { refresh } = await abrir(env.CHAVE_COFRE, guardado);
      revogado = (await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: refresh }) })).ok;
    } catch { revogado = false; }
    await env.COFRE.delete('google');
  }
  memoria = null;
  await env.COFRE.put('sessoes_desde', String(Date.now()));
  return { revogado };
}
