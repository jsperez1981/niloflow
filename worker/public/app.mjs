import { CASES, MODELS, NEW_FROM, TODAY } from './cases.mjs';
import { score } from './score.mjs';
import { aplicar } from './rules.mjs';

const $ = (id) => document.getElementById(id);
const KEY = 'niloflow-teste-ia-v3';
let done = {};
try { done = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const total = MODELS.length * CASES.length;
const has = (m, i) => done[`${m}-${i}`];

function summary() {
  return MODELS.map((model, m) => {
    const rows = CASES.map((k, i) => has(m, i) && { i, k, r: has(m, i), s: score(k, aplicar(has(m, i).json, k.frase, TODAY)) }).filter(Boolean);
    return { name: model.name, rows, ok: rows.filter((x) => x.s.ok).length, novas: rows.filter((x) => x.s.ok && x.i >= NEW_FROM).length, inv: rows.filter((x) => x.s.invencoes.length).length,
      ms: rows.length ? Math.round(rows.reduce((a, x) => a + x.r.ms, 0) / rows.length) : 0,
      ent: rows.reduce((a, x) => a + (x.r.uso?.prompt_tokens || 0), 0), sai: rows.reduce((a, x) => a + (x.r.uso?.completion_tokens || 0), 0) };
  });
}

const line = (x) => `#${x.i + 1} "${x.k.frase}": ${[...x.s.erros, ...x.s.invencoes.map((v) => `inventou ${v}`)].join('; ')}`;

function render() {
  const s = summary();
  $('bar').value = Object.keys(done).length;
  $('sum').replaceChildren(...s.map((x) => {
    const tr = document.createElement('tr');
    for (const v of [x.name, `${x.ok} de ${x.rows.length}`, x.novas, x.inv, x.rows.length ? `${(x.ms / 1000).toFixed(1)} s` : '']) {
      const td = document.createElement('td'); td.textContent = v; tr.append(td);
    }
    return tr;
  }));
  $('diff').replaceChildren(...s.flatMap((x) => x.rows.filter((r) => !r.s.ok).map((r) => {
    const li = document.createElement('li'); li.textContent = `${x.name} ${line(r)}`; return li;
  })));
  $('start').textContent = Object.keys(done).length >= total ? 'Teste concluído' : Object.keys(done).length ? 'Continuar o teste' : 'Começar o teste';
  $('start').disabled = Object.keys(done).length >= total;
}

async function run() {
  $('start').disabled = true;
  for (let i = 0; i < CASES.length; i++) for (let m = 0; m < MODELS.length; m++) {
    if (has(m, i)) continue;
    $('status').textContent = `${MODELS[m].name}, frase ${i + 1} de ${CASES.length}`;
    let data;
    for (let t = 0; t < 2 && !data?.ms; t++) {
      try { data = await (await fetch(`/api/run?m=${m}&i=${i}`, { method: 'POST' })).json(); }
      catch (e) { data = { erro: e.message }; }
    }
    if (data.erro) {
      render();
      $('status').textContent = `Parou em ${MODELS[m].name}, frase ${i + 1}: ${data.erro}. O que já foi feito está salvo.`;
      return;
    }
    done[`${m}-${i}`] = data;
    try { localStorage.setItem(KEY, JSON.stringify(done)); } catch {}
    render();
  }
  $('status').textContent = 'Terminou. Toque em Copiar resultado e cole na conversa com o Claude.';
}

$('start').onclick = () => run();
$('copy').onclick = async () => {
  const text = summary().map((x) => [
    `${x.name}: ${x.ok} de ${x.rows.length} certas (${x.novas} nas 15 inéditas), inventou em ${x.inv}, ${x.ms} ms em média, tokens ${x.ent} entrada e ${x.sai} saída`,
    ...x.rows.filter((r) => !r.s.ok).map((r) => `  ${line(r)}${r.r.json ? ` | ${JSON.stringify(r.r.json)}` : ` | ${r.r.raw ?? ''}`}`),
  ].join('\n')).join('\n\n') + `\n\n${$('status').textContent}`;
  try { await navigator.clipboard.writeText(text); $('copy-msg').textContent = 'Copiado.'; }
  catch { $('copy-msg').textContent = 'Não deu para copiar. Tire um print.'; }
};
render();

// Bloco 3: chama cada tamanho 10 vezes. O tempo de processamento aparece no painel da Cloudflare.
$('cpu').onclick = async () => {
  $('cpu').disabled = true;
  const linhas = [];
  for (const nome of ['abertos', '60dias', 'ano']) {
    let ok = 0, lidos = '?';
    for (let i = 0; i < 10; i++) {
      $('cpu-msg').textContent = `Medindo ${nome}, ${i + 1} de 10`;
      try { const r = await fetch(`/api/revisao-${nome}`, { method: 'POST' }); if (r.ok) { ok++; lidos = (await r.json()).lidos; } } catch {}
      await new Promise((f) => setTimeout(f, 300));
    }
    linhas.push(`${nome}: ${ok} de 10 funcionaram, ${lidos} registros`);
    $('cpu-out').textContent = linhas.join('\n');
  }
  $('cpu-msg').textContent = 'Terminou. Agora veja o tempo no painel da Cloudflare.';
  $('cpu').disabled = false;
};
