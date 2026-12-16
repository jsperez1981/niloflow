// Compara a resposta da IA com o esperado. "inventou" = preencheu algo que a frase não diz.
const TASK = new Set(['tarefa', 'lembrete']);
const sameType = (a, b, hasHour) => a === b || (TASK.has(a) && TASK.has(b)) ||
  (hasHour && [a, b].every((t) => t === 'compromisso' || TASK.has(t)));
const list = (v) => (Array.isArray(v) ? v : []);
const eqSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

export function score(expected, got) {
  const erros = [], invencoes = [];
  if (!got || !Array.isArray(got.itens)) return { ok: false, erros: ['resposta fora do formato'], invencoes };
  if (got.itens.length !== expected.itens.length) {
    erros.push(`esperava ${expected.itens.length} item(ns), vieram ${got.itens.length}`);
  }
  expected.itens.forEach((e, i) => {
    const g = got.itens[i];
    if (!g) return;
    const n = expected.itens.length > 1 ? `item ${i + 1}: ` : '';
    const several = expected.itens.length > 1;
    if (!sameType(e.tipo, g.tipo, several && e.horas)) erros.push(`${n}tipo ${g.tipo}, esperava ${e.tipo}`);
    const check = (campo, esp, veio) => {
      if (esp === veio) return;
      if (esp === null && veio !== null) invencoes.push(`${n}${campo} ${veio}`);
      else erros.push(`${n}${campo} ${veio ?? 'vazio'}, esperava ${esp}`);
    };
    if (e.data !== null) check('data', e.data ?? null, g.data || null);
    const eh = e.horas ?? [], gh = list(g.horas);
    if (!eqSet(eh, gh)) (eh.length ? erros : invencoes).push(`${n}hora ${gh.join(' e ') || 'vazia'}`);
    check('duração', e.duracao_min ?? null, g.duracao_min || null);
    check('prioridade', e.prioridade ?? null, g.prioridade || null);
    check('repetição', e.recorrencia ?? null, g.recorrencia || null);
    check('valor', e.valor ?? null, g.valor || null);
    if (e.dias_semana && !eqSet(e.dias_semana, list(g.dias_semana))) erros.push(`${n}dias ${list(g.dias_semana).join(', ') || 'vazios'}`);
    if (e.familia !== undefined && e.familia !== !!g.familia) erros.push(`${n}família ${g.familia ? 'sim' : 'não'}`);
    if (!!e.surpresa !== !!g.surpresa) erros.push(`${n}surpresa ${g.surpresa ? 'sim' : 'não'}`);
  });
  for (const f of expected.falta) if (!list(got.falta).includes(f)) erros.push(`não perguntou: ${f}`);
  return { ok: !erros.length && !invencoes.length, erros, invencoes };
}
