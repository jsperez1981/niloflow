import { COMPARAR6, FRASES6, IDEIAS6, ORGANIZAR6 } from './frases6.mjs';
const $ = (id) => document.getElementById(id);
let texto = '';
const nome = (n) => (n ? IDEIAS6[n - 1] : 'nenhuma');
const PARTES = [
  ['frases', 'Frases', FRASES6, ([frase, n, cat, tipo], r) => [frase, [
    r.partes.length !== n && `separou em ${r.partes.length || 1}, esperado ${n || 1}${r.partes.length ? ` (${r.partes.join(' | ')})` : ''}`,
    cat && !cat.includes(r.categoria) && `categoria ${r.categoria || 'nenhuma'}, esperado ${cat.map((c) => c || 'nenhuma').join(' ou ')}`,
    tipo && !tipo.includes(r.tipo) && `tipo ${r.tipo || 'nenhum'}, esperado ${tipo.join(' ou ')}`]]],
  ['comparar', 'Parte de qual ideia', COMPARAR6, ([frase, n], r) => [frase, [(r.numero || 0) !== n && `disse ${nome(r.numero)}, esperado ${nome(n)}`]]],
  ['organizar', 'Organizar', ORGANIZAR6, (o, r) => {
    const g = r.organizado, t = JSON.stringify(g).toLowerCase();
    return [o.titulo, [...o.palavras.filter((p) => !t.includes(p.toLowerCase())).map((p) => `sumiu "${p}"`), o.conflito !== g.duvidas.length > 0 && (o.conflito ? 'não viu a contradição' : 'viu contradição onde não há')]];
  }],
];
$('rodar').onclick = async () => {
  $('rodar').disabled = true; $('copiar').disabled = true;
  const linhas = [], difere = [], feitos = []; let vazou = 0, parou = '';
  for (const [parte, titulo, lista, conferir] of PARTES) {
    let certas = 0, feitas = 0, ms = 0;
    for (let i = 0; i < lista.length && !parou; i++) {
      $('saida').textContent = `${titulo}: ${i + 1} de ${lista.length}...`;
      let r;
      for (let t = 0; t < 2; t++) { try { const p = await fetch(`/api/etapa6?parte=${parte}&i=${i}`, { method: 'POST' }); r = { ...await p.json(), codigo: p.status }; } catch { r = { erro: 'sem internet', codigo: 0 }; } if (r.codigo === 200 || r.codigo === 429) break; }
      if (r.codigo === 429) { parou = `Parou em ${titulo}, ${i + 1}: ${r.erro}`; break; }
      feitas++;
      const [oque, erros] = r.erro ? [Array.isArray(lista[i]) ? lista[i][0] : lista[i].titulo, [r.erro]] : conferir(lista[i], r), e = erros.filter(Boolean);
      if (r.vazou) { vazou++; e.push('um nome escapou'); }
      ms += r.ms || 0;
      if (e.length) difere.push(`${titulo} ${i + 1}. ${oque}: ${e.join('; ')}`); else certas++;
      if (parte === 'organizar' && r.organizado) feitos.push(`${r.titulo || oque}\n${r.organizado.resumo || '(sem resumo)'}\n${r.organizado.grupos.map((g) => `${g.titulo}: ${g.linhas.map((l) => `${l.texto} [${l.notas.join(', ')}]`).join('; ')}`).join('\n')}${r.organizado.duvidas.map((d) => `\nDecidir: ${d.texto}`).join('')}`);
    }
    if (feitas) linhas.push(`${titulo}: ${certas} de ${feitas} certas, ${(ms / feitas / 1000).toFixed(1).replace('.', ',')} s em média`);
  }
  texto = [...linhas, `Nomes que escaparam: ${vazou}`, parou, difere.length ? `\nDiferentes:\n${difere.join('\n')}` : 'Nenhuma diferença', feitos.length && `\nOrganizados:\n${feitos.join('\n\n')}`].filter(Boolean).join('\n');
  $('saida').textContent = texto; $('rodar').disabled = false; $('copiar').disabled = false;
};
$('copiar').onclick = async () => { try { await navigator.clipboard.writeText(texto); $('copiar').textContent = 'Copiado'; } catch { $('copiar').textContent = 'Selecione o texto abaixo e copie'; } };
