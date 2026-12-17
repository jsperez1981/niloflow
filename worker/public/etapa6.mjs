import { FRASES6 } from './frases6.mjs';
const $ = (id) => document.getElementById(id);
let texto = '';
$('rodar').onclick = async () => {
  $('rodar').disabled = true; $('copiar').disabled = true;
  const difere = []; let certas = 0, feitas = 0, vazou = 0, ms = 0, parou = '';
  for (let i = 0; i < FRASES6.length; i++) {
    $('saida').textContent = `Frase ${i + 1} de ${FRASES6.length}...`;
    let r;
    for (let t = 0; t < 2; t++) { try { const p = await fetch(`/api/etapa6?i=${i}`, { method: 'POST' }); r = { ...await p.json(), codigo: p.status }; } catch { r = { erro: 'sem internet', codigo: 0 }; } if (r.codigo === 200 || r.codigo === 429) break; }
    if (r.codigo === 429) { parou = `Parou na frase ${i + 1}: ${r.erro}`; break; }
    feitas++;
    const [frase, n, cat, tipo] = FRASES6[i], e = [];
    if (r.erro) e.push(r.erro);
    else {
      ms += r.ms;
      if (r.vazou) { vazou++; e.push('um nome escapou'); }
      if (r.partes.length !== n) e.push(`separou em ${r.partes.length || 1}, esperado ${n || 1}${r.partes.length ? ` (${r.partes.join(' | ')})` : ''}`);
      if (cat && !cat.includes(r.categoria)) e.push(`categoria ${r.categoria || 'nenhuma'}, esperado ${cat.map((c) => c || 'nenhuma').join(' ou ')}`);
      if (tipo && !tipo.includes(r.tipo)) e.push(`tipo ${r.tipo || 'nenhum'}, esperado ${tipo.join(' ou ')}`);
    }
    if (e.length) difere.push(`${i + 1}. ${frase}: ${e.join('; ')}`); else certas++;
  }
  texto = [`Etapa 6, Gemma: ${certas} de ${feitas} certas`, `Nomes que escaparam: ${vazou}`, `Tempo médio: ${feitas ? (ms / feitas / 1000).toFixed(1).replace('.', ',') : 0} s`, parou, difere.length ? `\nDiferentes:\n${difere.join('\n')}` : 'Nenhuma diferença'].filter(Boolean).join('\n');
  $('saida').textContent = texto; $('rodar').disabled = false; $('copiar').disabled = false;
};
$('copiar').onclick = async () => { try { await navigator.clipboard.writeText(texto); $('copiar').textContent = 'Copiado'; } catch { $('copiar').textContent = 'Selecione o texto abaixo e copie'; } };
