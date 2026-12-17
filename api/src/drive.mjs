// Arquivos do Niloflow no Drive. Aqui ninguém lê nem muda o conteúdo: quem junta e decide é o app no iPhone.
const DRIVE = 'https://www.googleapis.com/drive/v3', ENVIO = 'https://www.googleapis.com/upload/drive/v3';
const PASTA = 'application/vnd.google-apps.folder';
export const NOME = /^(abertos|abertos-versoes|concluidos-\d{4})\.json$/;
// Ajustes do app e respostas da IA. Ficam à parte: não são registros.
export const OUTRO = /^(ajustes|ia)\.json$/;
export const ID = /^[\w-]{10,100}$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
export const LIMITE = 20e6;
const COPIAS = 7;
const q = (o) => new URLSearchParams(o);
const erro = (m, status) => Object.assign(new Error(m), { status });

export function drive(api, kv) {
  const json = (method, corpo) => ({ method, body: JSON.stringify(corpo), headers: { 'content-type': 'application/json' } });
  async function listar(filtro, campos = 'id,name,md5Checksum,createdTime') {
    const l = [];
    let pageToken;
    do {
      const r = await api(`${DRIVE}/files?${q({ q: `${filtro} and trashed=false`, fields: `nextPageToken,files(${campos})`, orderBy: 'createdTime', pageSize: 200, ...(pageToken ? { pageToken } : {}) })}`);
      l.push(...r.files);
      pageToken = r.nextPageToken;
    } while (pageToken);
    return l;
  }
  const filhos = (pasta, tipo = '') => listar(`'${pasta}' in parents${tipo}`);
  const criarPasta = async (name, pai) => (await api(`${DRIVE}/files?fields=id`, json('POST', { name, mimeType: PASTA, ...(pai ? { parents: [pai] } : {}) }))).id;

  // Pasta principal: pelo código guardado, para continuar certa mesmo se for renomeada ou movida.
  async function pasta() {
    const id = await kv.get('pasta');
    if (id) {
      const p = await api(`${DRIVE}/files/${id}?fields=id,trashed`).catch((e) => { if (e.status === 404) return null; throw e; });
      if (p && !p.trashed) return id;
    }
    const nova = (await listar(`name='Niloflow' and mimeType='${PASTA}'`))[0]?.id || await criarPasta('Niloflow');
    await kv.put('pasta', nova);
    return nova;
  }
  const pastaCopias = async (raiz, criar) => (await listar(`'${raiz}' in parents and name='Cópias' and mimeType='${PASTA}'`))[0]?.id || (criar ? criarPasta('Cópias', raiz) : null);
  const dias = async (copias) => (copias ? (await filhos(copias, ` and mimeType='${PASTA}'`)).filter((d) => DIA.test(d.name)).sort((a, b) => b.name.localeCompare(a.name)) : []);
  const apagar = (id) => api(`${DRIVE}/files/${id}`, { method: 'DELETE' });

  return {
    async situacao() {
      const raiz = await pasta();
      const [arquivos, copias] = await Promise.all([filhos(raiz), pastaCopias(raiz).then(dias)]);
      return { arquivos: arquivos.filter((f) => NOME.test(f.name)).map((f) => ({ id: f.id, nome: f.name, md5: f.md5Checksum })), copias: copias.map((c) => ({ id: c.id, dia: c.name })), outros: arquivos.filter((f) => OUTRO.test(f.name)).map((f) => ({ id: f.id, nome: f.name, md5: f.md5Checksum })) };
    },
    async abertos() {
      const f = (await filhos(await pasta())).find((a) => a.name === 'abertos.json');
      return f ? JSON.parse((await (await api(`${DRIVE}/files/${f.id}?alt=media`, {}, true)).text()) || '{}').itens || [] : [];
    },
    copia: async (id) => (await filhos(id)).filter((f) => NOME.test(f.name)).map((f) => ({ id: f.id, nome: f.name, md5: f.md5Checksum })),
    baixar: (id) => api(`${DRIVE}/files/${id}?alt=media`, {}, true),
    // "esperado" é o que o app viu por último. Se o Drive mudou nesse meio tempo, recusa e o app junta de novo.
    // "novo" troca o arquivo por outro: some também o histórico de versões que o Drive guarda.
    async gravar({ nome, corpo, esperado, novo, copia }) {
      const onde = copia || await pasta();
      const atuais = (await filhos(onde)).filter((f) => f.name === nome);
      if (esperado !== null && atuais.map((f) => f.md5Checksum).join(',') !== esperado) throw erro('Mudou no Drive', 409);
      let r;
      if (atuais.length && !novo) {
        r = await api(`${ENVIO}/files/${atuais[0].id}?uploadType=media&fields=id,md5Checksum`, { method: 'PATCH', body: corpo, headers: { 'content-type': 'application/json' } });
        for (const f of atuais.slice(1)) await apagar(f.id);
      } else {
        const marca = `niloflow-${crypto.randomUUID()}`;
        const partes = new Blob([`--${marca}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: nome, parents: [onde], mimeType: 'application/json' })}\r\n--${marca}\r\ncontent-type: application/json\r\n\r\n`, corpo, `\r\n--${marca}--`]);
        r = await api(`${ENVIO}/files?uploadType=multipart&fields=id,md5Checksum`, { method: 'POST', body: partes, headers: { 'content-type': `multipart/related; boundary=${marca}` } });
        for (const f of atuais) await apagar(f.id);
      }
      return { id: r.id, md5: r.md5Checksum };
    },
    // Cópia do dia, feita dentro do próprio Drive. Guarda as 7 mais novas.
    async copiar(dia) {
      const raiz = await pasta(), arquivos = (await filhos(raiz)).filter((f) => NOME.test(f.name));
      if (!arquivos.length) return { feita: false, motivo: 'Ainda não há registros no Drive' };
      const copias = await pastaCopias(raiz, true), antes = await dias(copias);
      if (antes.some((d) => d.name === dia)) return { feita: false, motivo: 'A cópia de hoje já existe' };
      const nova = await criarPasta(`em andamento ${dia}`, copias);
      try {
        for (const f of arquivos) await api(`${DRIVE}/files/${f.id}/copy?fields=id`, json('POST', { name: f.name, parents: [nova] }));
        await api(`${DRIVE}/files/${nova}?fields=id`, json('PATCH', { name: dia }));
      } catch (e) { await apagar(nova).catch(() => {}); throw e; }
      for (const d of antes.slice(COPIAS - 1)) await apagar(d.id);
      return { feita: true, dia };
    },
    // Começar do zero: apaga de vez as cópias diárias e os dois arquivos de teste do começo do projeto.
    async zerar() {
      const raiz = await pasta(), copias = await pastaCopias(raiz), testes = (await filhos(raiz)).filter((f) => /^(abertos|painel)-teste\.json$/.test(f.name)), antes = copias ? await filhos(copias, ` and mimeType='${PASTA}'`) : [];
      for (const f of [...antes, ...testes]) await apagar(f.id);
      return { copias: antes.length };
    },
    ultimaCopia: async () => (await dias(await pastaCopias(await pasta())))[0]?.name || null,
  };
}
