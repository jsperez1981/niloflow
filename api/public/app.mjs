const $ = (id) => document.getElementById(id);
const erro = new URLSearchParams(location.search).get('erro');
const AVISOS = { cancelado: 'Você cancelou a entrada no Google.', expirou: 'A entrada expirou. Tente de novo.' };
const saidas = {};
const hora = (s) => new Date(s).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
const linha = (r) => `${hora(r.inicio)}, ${r.origem}: ${r.ok ? `ok, ${r.lidos} registros e ${r.eventos} eventos` : `falhou, ${r.erro}`}`;
const texto = () => Object.entries(saidas).map(([k, v]) => `${k}\n${Object.entries(v).map(([a, b]) => `  ${a.replace(/_/g, ' ')}: ${b}`).join('\n')}`).join('\n\n');

async function situacao() {
  const s = await (await fetch('/api/situacao')).json();
  $('entrar').hidden = !s.entrar && s.conectado !== false;
  $('acoes').hidden = !s.conectado;
  $('msg').textContent = s.configurar ? `Falta configurar no Cloudflare: ${s.configurar.join(', ')}.` : s.erro ? `Erro: ${s.erro}` : s.conectado ? 'Conectado ao Google.' : erro ? (Object.hasOwn(AVISOS, erro) ? AVISOS[erro] : erro) : 'Pronto para conectar.';
  if (s.configurar || s.erro) $('entrar').hidden = true;
  $('rev').replaceChildren(...(s.revisoes || []).map((r) => { const li = document.createElement('li'); li.textContent = linha(r); return li; }));
  return s;
}
document.querySelectorAll('[data-a]').forEach((b) => {
  b.onclick = async () => {
    if (b.dataset.a === 'sair' && !confirm('Desconectar? A revisão automática para de funcionar até você conectar de novo.')) return;
    b.disabled = true;
    try { saidas[b.textContent] = await (await fetch(`/api/${b.dataset.a}`, { method: 'POST' })).json(); }
    catch (e) { saidas[b.textContent] = { erro: e.message }; }
    $('out').textContent = texto();
    b.disabled = false;
    situacao();
  };
});
$('copy').onclick = async () => {
  const t = `${texto()}\n\nRevisões\n${[...$('rev').children].map((l) => `  ${l.textContent}`).join('\n')}`;
  try { await navigator.clipboard.writeText(t); $('copy').textContent = 'Copiado'; } catch { $('copy').textContent = 'Não deu para copiar. Tire um print'; }
};
situacao().catch(() => { $('msg').textContent = 'Não consegui falar com o servidor. Recarregue a página.'; });
if (erro) history.replaceState(null, '', '/');
