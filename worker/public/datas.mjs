// Lê datas escritas em português sem usar IA. Só responde quando a frase tem uma única leitura.
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const DIA = 864e5;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const ultimoDia = (a, m) => new Date(Date.UTC(a, m + 1, 0)).getUTCDate();

// Devolve { data, corrigida }. data null = não há data clara; a decisão fica com a IA ou com a pessoa.
export function lerData(frase, hoje) {
  let t = ` ${frase.toLowerCase().replace(/[,.;:!?]/g, ' , ')} `.replace(/-feira/g, '').replace(/\s+/g, ' ');
  const corte = t.match(/^(.*)( não , | quer dizer | aliás | ou melhor | digo )(.*)$/);
  const corrigida = !!corte && /\d|amanhã|hoje|domingo|segunda|terça|quarta|quinta|sexta|sábado/.test(corte[1]) && !!achar(corte[3], hoje).length;
  if (corrigida) t = ` ${corte[3]} `;
  const unicas = [...new Set(achar(t, hoje))];
  return { data: unicas.length === 1 ? unicas[0] : null, corrigida };
}

function achar(texto, hoje) {
  const t0 = Date.parse(`${hoje}T00:00:00Z`);
  const agora = new Date(t0);
  const [ano, mes, dia] = [agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate()];
  const achadas = [];
  let t = texto;
  const tirar = (re, f) => { t = t.replace(re, (...m) => { const d = f(...m); if (d) achadas.push(d); return ' # '; }); };
  const noMes = (d, m) => { const a = m < mes || (m === mes && d < dia) ? ano + 1 : ano; return d >= 1 && d <= ultimoDia(a, m) ? iso(Date.UTC(a, m, d)) : null; };
  const nomes = MESES.join('|');

  tirar(/antes d[oe] natal/g, () => noMes(24, 11));
  tirar(new RegExp(`(?:fim|final) d[eo] (?:mês de )?(${nomes})`, 'g'), (_, m) => { const i = MESES.indexOf(m); return noMes(ultimoDia(i < mes ? ano + 1 : ano, i), i); });
  tirar(new RegExp(`(?:dia |em |até )?\\b(\\d{1,2}|primeiro|1º) de (${nomes})\\b`, 'g'), (_, d, m) => noMes(/^\d+$/.test(d) ? +d : 1, MESES.indexOf(m)));
  tirar(/\bdia (\d{1,2})\b/g, (_, d) => {
    for (let i = d >= dia ? 0 : 1; i < 13; i++) { const x = new Date(Date.UTC(ano, mes + i, 1)); if (+d >= 1 && +d <= ultimoDia(x.getUTCFullYear(), x.getUTCMonth())) return iso(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), +d)); }
    return null;
  });
  tirar(/depois de amanhã/g, () => iso(t0 + 2 * DIA));
  tirar(/(?<![a-zà-ú])amanhã(?![a-zà-ú])/g, () => iso(t0 + DIA));
  tirar(/(?<![a-zà-ú])hoje(?![a-zà-ú])/g, () => iso(t0));
  tirar(/\bdaqui a (\d{1,3}) dias\b/g, (_, n) => iso(t0 + n * DIA));
  // "Toda terça" é repetição, não data.
  t = t.replace(new RegExp(`tod[ao]s?(?: as| os)? (?:${SEMANA.join('|')})s?(?:(?: ,)? e (?:${SEMANA.join('|')})s?)*`, 'g'), ' # ');
  // "A segunda reunião", "terça parte" e "quinta da semana que vem" têm mais de uma leitura: fica para a IA ou para a pessoa.
  t = t.replace(/(?<= (?:a|uma) )(segunda|terça|quarta|quinta|sexta)(?= [a-zà-ú])|(?:terça|quarta|quinta) parte|(?:domingo|segunda|terça|quarta|quinta|sexta|sábado) da (?:outra )?semana[^,]*/g, ' # ');
  // Dia da semana é o próximo que vem, nunca hoje. "Que vem" não muda a conta.
  tirar(new RegExp(`(?<![a-zà-ú])(${SEMANA.join('|')})(?![a-zà-ú])`, 'g'), (_, d) => iso(t0 + (((SEMANA.indexOf(d) - agora.getUTCDay() + 7) % 7) || 7) * DIA));
  return achadas;
}
