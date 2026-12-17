// Agenda do Google. Lê a pessoal e o Family; só cria, muda ou apaga evento com o código do próprio Niloflow.
const AGENDA = 'https://www.googleapis.com/calendar/v3', FUSO = 'America/Sao_Paulo';
export const EVENTO = /^nf[0-9a-v]{8,100}$/, CAL = /^(pessoal|family)$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/, HORA = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;
const q = (o) => new URLSearchParams(o);
const erro = (m, status) => Object.assign(new Error(m), { status });
export const doFamily = (c) => c.accessRole === 'owner' && !c.primary && /family|família/i.test(c.summary);

export function agenda(api, lembrar) {
  const json = (method, corpo) => ({ method, body: JSON.stringify(corpo), headers: { 'content-type': 'application/json' } });
  async function calendarios() {
    if (lembrar.ate > Date.now()) return lembrar.cals;
    const l = (await api(`${AGENDA}/users/me/calendarList?fields=items(id,summary,primary,accessRole)`)).items || [];
    const cals = { pessoal: l.find((c) => c.primary)?.id || null, family: l.find(doFamily)?.id || null };
    Object.assign(lembrar, { cals, ate: Date.now() + 6e5 });
    return cals;
  }
  async function onde(cal, id = '') {
    const c = (await calendarios())[cal];
    if (!c) throw erro(`Não achei a agenda ${cal === 'family' ? 'Family' : 'pessoal'}`, 404);
    return `${AGENDA}/calendars/${encodeURIComponent(c)}/events${id && `/${id}`}`;
  }
  const CAMPOS = 'id,status,summary,start,end,transparency,extendedProperties/private';
  const limpo = (e) => ({ id: e.id, titulo: e.summary || '', ...(e.start?.date ? { dia: e.start.date, ateDia: e.end?.date } : { de: e.start?.dateTime, ate: e.end?.dateTime }), livre: e.transparency === 'transparent', ...(EVENTO.test(e.id) ? { item: e.extendedProperties?.private?.item, base: e.extendedProperties?.private?.base } : {}), cancelado: e.status === 'cancelled' });
  async function listar(url, filtro) {
    const l = [];
    let pageToken;
    do {
      const r = await api(`${url}?${q({ singleEvents: true, orderBy: 'startTime', maxResults: 1000, fields: `nextPageToken,items(${CAMPOS})`, ...filtro, ...(pageToken ? { pageToken } : {}) })}`);
      l.push(...(r.items || []));
      pageToken = r.nextPageToken;
    } while (pageToken && l.length < 5000);
    return l.filter((e) => e.status !== 'cancelled' && e.start).map(limpo);
  }
  return {
    // Todos de "de" até "ate", mais os do app sem limite de data.
    async ler(de, ate) {
      if (!DIA.test(de) || !DIA.test(ate)) throw erro('Pedido inválido', 400);
      const cals = await calendarios(), r = {};
      await Promise.all(Object.keys(cals).filter((c) => cals[c]).map(async (c) => {
        const url = await onde(c), timeMin = `${de}T00:00:00-03:00`, timeMax = `${ate}T00:00:00-03:00`;
        const [perto, longe] = await Promise.all([listar(url, { timeMin, timeMax }), listar(url, { timeMin: timeMax, privateExtendedProperty: 'niloflow=1' })]);
        r[c] = [...new Map([...perto, ...longe].map((e) => [e.id, e])).values()];
      }));
      return r;
    },
    // Tudo o que o app já criou, de qualquer data.
    async doApp() {
      const cals = await calendarios();
      const l = await Promise.all(Object.keys(cals).filter((c) => cals[c]).map(async (c) => (await listar(await onde(c), { privateExtendedProperty: 'niloflow=1' })).filter((e) => EVENTO.test(e.id)).map((e) => ({ cal: c, id: e.id, item: e.item }))));
      return l.flat();
    },
    async ver(cal, id) {
      const e = await api(`${await onde(cal, id)}?fields=${CAMPOS}`).catch((x) => { if (x.status === 404) return null; throw x; });
      return { evento: e && limpo(e) };
    },
    async gravar(cal, id, { titulo, de, ate, item, base, soBase }) {
      // O app aceitou o que está na agenda: só anota isso, sem mexer no evento.
      if (soBase === true && typeof base === 'string' && base && base.length <= 2000) {
        await api(`${await onde(cal, id)}?sendUpdates=none&fields=id`, json('PATCH', { extendedProperties: { private: { base } } }));
        return { feito: 'anotou' };
      }
      if (![titulo, item, base].every((t) => typeof t === 'string' && t && t.length <= 2000) || !HORA.test(de) || !HORA.test(ate) || ate <= de) throw erro('Pedido inválido', 400);
      const corpo = { summary: titulo, status: 'confirmed', start: { dateTime: `${de}:00`, timeZone: FUSO, date: null }, end: { dateTime: `${ate}:00`, timeZone: FUSO, date: null }, extendedProperties: { private: { niloflow: '1', item, base } } };
      const url = await onde(cal, id);
      const mudar = () => api(`${url}?sendUpdates=none&fields=id`, json('PATCH', corpo));
      try { await mudar(); return { feito: 'mudou' }; } catch (e) { if (e.status !== 404) throw e; }
      try {
        await api(`${await onde(cal)}?sendUpdates=none&fields=id`, json('POST', { ...corpo, id, start: { dateTime: corpo.start.dateTime, timeZone: FUSO }, end: { dateTime: corpo.end.dateTime, timeZone: FUSO }, reminders: { useDefault: false, overrides: [] } }));
        return { feito: 'criou' };
      } catch (e) { if (e.status !== 409) throw e; await mudar(); return { feito: 'mudou' }; }
    },
    // Antes de apagar, marca que foi o app. Assim ele sabe distinguir do que você apagou direto no Google.
    async apagar(cal, id) {
      const sumiu = (e) => { if (![404, 410].includes(e.status)) throw e; };
      await api(`${await onde(cal, id)}?sendUpdates=none&fields=id`, json('PATCH', { extendedProperties: { private: { base: 'tirado-pelo-app' } } })).catch(sumiu);
      await api(`${await onde(cal, id)}?sendUpdates=none`, { method: 'DELETE' }).catch(sumiu);
      return { feito: 'apagou' };
    },
  };
}
