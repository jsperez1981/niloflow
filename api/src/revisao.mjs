// Revisão automática só com regras fixas. Devolve um painel e propostas: não altera os registros.
const DIA = 864e5;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const PASSO = { diaria: 1, semanal: 7, mensal: 30, trimestral: 91, anual: 365 };

export function revisar(registros, hoje) {
  const t0 = Date.parse(`${hoje}T00:00:00Z`);
  const fim = iso(t0 + 7 * DIA);
  const painel = { hoje: [], proximos: 0, atrasados: [], conflitos: [], sem_categoria: 0, recorrentes: 0, concluidos: 0, arquivar: 0, pendencias: {}, categorias: {}, provisionados: [] };
  const agenda = new Map();
  for (const r of registros) {
    if (r.estado === 'concluido') {
      painel.concluidos++;
      if (Date.parse(r.concluido_em) < t0 - 60 * DIA) painel.arquivar++;
      continue;
    }
    if (r.categoria) painel.categorias[r.categoria] = (painel.categorias[r.categoria] || 0) + 1; else painel.sem_categoria++;
    painel.pendencias[r.responsavel] = (painel.pendencias[r.responsavel] || 0) + 1;
    if (r.recorrencia) {
      painel.recorrentes++;
      const passo = PASSO[r.recorrencia];
      const base = r.data ? Date.parse(`${r.data}T00:00:00Z`) : t0;
      for (let i = 1; i <= 12; i++) painel.provisionados.push([r.id, iso(base + i * passo * DIA)]);
    }
    if (!r.data) continue;
    if (r.data < hoje) painel.atrasados.push(r.id);
    else if (r.data === hoje) painel.hoje.push(r.id);
    else if (r.data <= fim) painel.proximos++;
    if (r.hora && r.data >= hoje) {
      const ini = Number(r.hora.slice(0, 2)) * 60 + Number(r.hora.slice(3));
      const l = agenda.get(r.data); const x = [ini, ini + (r.duracao_min || 0), r.id];
      if (l) l.push(x); else agenda.set(r.data, [x]);
    }
  }
  for (const l of agenda.values()) {
    l.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && l[j][0] < l[i][1]; j++) painel.conflitos.push([l[i][2], l[j][2]]);
  }
  return painel;
}
