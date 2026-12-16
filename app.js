'use strict';
const $ = (id) => document.getElementById(id);
const state = { launch: 0, records: [], answers: {}, home: false, online: null, sw: false, persist: null };
let db;

function openDb() {
  return new Promise((ok, fail) => {
    const r = indexedDB.open('niloflow-teste', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('records', { keyPath: 'id' });
      r.result.createObjectStore('kv');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}

// Só confirma depois que a transação termina, para nunca dizer "salvo" antes da hora.
function tx(store, mode, fn) {
  return new Promise((ok, fail) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => ok(req.result);
    t.onerror = t.onabort = () => fail(t.error);
  });
}

async function checkNet() {
  if (!navigator.onLine) return false;
  const c = new AbortController();
  const timer = setTimeout(() => c.abort(), 4000);
  try {
    return (await fetch('ping.txt?' + Date.now(), { cache: 'no-store', signal: c.signal })).ok;
  } catch { return false; } finally { clearTimeout(timer); }
}

const yn = (v) => (v === null || v === undefined ? 'não testado' : v ? 'sim' : 'não');

function render() {
  const off = state.records.filter((r) => r.offline);
  const kept = off.filter((r) => r.launch < state.launch);
  const passed = kept.length >= 5;
  $('s-home').textContent = yn(state.home);
  $('s-net').textContent = state.online === null ? 'verificando' : yn(state.online);
  $('s-sw').textContent = yn(state.sw);
  $('s-persist').textContent = yn(state.persist);
  $('offline-result').textContent = passed
    ? `Passou: ${kept.length} registros sem internet continuam aqui depois de reabrir.`
    : off.length >= 5
      ? 'Agora feche o app por completo e abra de novo, ainda em modo avião.'
      : `Salvos sem internet: ${off.length} de 5.`;
  $('list').replaceChildren(...[...state.records].reverse().map((r) => {
    const li = document.createElement('li');
    li.textContent = r.text;
    const s = document.createElement('span');
    s.textContent = `${new Date(r.at).toLocaleString('pt-BR')}, ${r.offline ? 'sem internet' : 'com internet'}`;
    li.append(s);
    return li;
  }));
  document.querySelectorAll('[data-q]').forEach((b) =>
    b.setAttribute('aria-pressed', String(state.answers[b.dataset.q] === b.dataset.v)));
  $('mic-result').textContent = state.answers.microfone || '';
  const ios = (navigator.userAgent.match(/(?:OS|Version)[ /]([\d_.]+)/) || [])[1] || 'não identificado';
  $('report').textContent = [
    `Aberto pela tela inicial: ${yn(state.home)}`,
    `Pronta para abrir sem internet: ${yn(state.sw)}`,
    `Dados protegidos contra limpeza: ${yn(state.persist)}`,
    `Registros sem internet que sobreviveram: ${kept.length} (${passed ? 'passou' : 'ainda não passou'})`,
    `Ditado com internet: ${state.answers.ditadoOnline || 'não testado'}`,
    `Ditado em modo avião: ${state.answers.ditadoOffline || 'não testado'}`,
    `Microfone no app: ${state.answers.microfone || 'não testado'}`,
    `Versão informada pelo navegador: ${ios.replace(/_/g, '.')}`,
  ].join('\n');
}

async function answer(key, value) {
  state.answers[key] = value;
  render();
  await tx('kv', 'readwrite', (s) => s.put({ ...state.answers }, 'answers'));
}

async function refreshNet() { state.online = await checkNet(); render(); }

$('save').onclick = async () => {
  const text = $('rec').value.trim();
  if (!text) { $('save-msg').textContent = 'Escreva algo antes de salvar.'; return; }
  $('save').disabled = true;
  try {
    state.online = await checkNet();
    const rec = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, text, at: Date.now(), offline: !state.online, launch: state.launch };
    await tx('records', 'readwrite', (s) => s.add(rec));
    state.records.push(rec);
    $('rec').value = '';
    $('save-msg').textContent = 'Salvo neste iPhone.';
  } catch (e) {
    $('save-msg').textContent = `Não salvou (${e && e.name}). O texto continua no campo.`;
  } finally { $('save').disabled = false; render(); }
};

document.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => answer(b.dataset.q, b.dataset.v); });

$('mic').onclick = () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { answer('microfone', 'não existe neste navegador'); return; }
  const rec = new SR();
  let done = false;
  const finish = (msg) => { if (done) return; done = true; clearTimeout(timer); $('mic').disabled = false; answer('microfone', msg); };
  const timer = setTimeout(() => { finish('não respondeu em 15 segundos'); try { rec.abort(); } catch {} }, 15000);
  rec.lang = 'pt-BR';
  rec.interimResults = false;
  rec.onresult = (e) => finish(`funcionou, ouviu "${e.results[0][0].transcript}"`);
  rec.onerror = (e) => finish(`falhou (${e.error})`);
  rec.onend = () => finish('terminou sem texto');
  $('mic').disabled = true;
  $('mic-result').textContent = 'Ouvindo. Fale a frase de teste.';
  try { rec.start(); } catch (e) { finish(`falhou (${e.name})`); }
};

$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('report').textContent);
    $('copy-msg').textContent = 'Copiado. Cole na conversa com o Claude.';
  } catch { $('copy-msg').textContent = 'Não deu para copiar. Tire um print desta parte.'; }
};

(async () => {
  state.home = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  render();
  try {
    db = await openDb();
    state.launch = ((await tx('kv', 'readonly', (s) => s.get('launch'))) || 0) + 1;
    await tx('kv', 'readwrite', (s) => s.put(state.launch, 'launch'));
    state.answers = (await tx('kv', 'readonly', (s) => s.get('answers'))) || {};
    state.records = (await tx('records', 'readonly', (s) => s.getAll())).sort((a, b) => a.at - b.at);
  } catch (e) { $('save-msg').textContent = `O armazenamento não abriu (${e && e.name}).`; $('save').disabled = true; }
  render();
  if (navigator.storage && navigator.storage.persist) {
    try { state.persist = (await navigator.storage.persisted()) || (await navigator.storage.persist()); } catch {}
  }
  render();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.ready.then(() => { state.sw = true; render(); });
  }
  addEventListener('online', refreshNet);
  addEventListener('offline', refreshNet);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshNet(); });
  refreshNet();
})();
