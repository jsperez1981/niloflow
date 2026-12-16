import { lerData } from './datas.mjs';

// Regras fixas do app, aplicadas depois da IA. A data que a frase diz com clareza é calculada aqui. Se a IA discordar, o app pergunta.
const DIA = [/\bdomingo\b/, /\bsegunda\b/, /\bterça\b/, /\bquarta\b/, /\bquinta\b/, /\bsexta\b/, /\bsábado\b/];
const PERIODO = /manhã|tarde|noite|madrugada|meio-dia|meia-noite/;

export function prioridade(frase) {
  const t = frase.toLowerCase();
  const diz = (p) => new RegExp(p).test(t) && !new RegExp(`(não é|não tem|nem é|sem|nada|pouco) (tão |muito |muita )?(${p})`).test(t);
  return diz('urgente|urgência') ? 'critica' : diz('importante') ? 'alta' : null;
}

const minutos = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };

export function aplicar(json, frase, hoje) {
  if (!json || !Array.isArray(json.itens)) return null;
  const r = structuredClone(json);
  const falta = new Set(Array.isArray(r.falta) ? r.falta : []);
  const t = frase.toLowerCase();
  const dias = DIA.map((re, i) => (re.test(t) ? i : -1)).filter((i) => i >= 0);
  for (const g of r.itens) {
    g.horas = Array.isArray(g.horas) ? g.horas : [];
    g.dias_semana = g.recorrencia && Array.isArray(g.dias_semana) ? g.dias_semana : [];
    g.prioridade = prioridade(frase);
    // Início e fim viram início e duração.
    if (!g.recorrencia && g.horas.length === 2) {
      g.duracao_min = g.duracao_min || Math.max(0, minutos(g.horas[1]) - minutos(g.horas[0])) || null;
      g.horas = [g.horas[0]];
    }
    // "Às 3" sem manhã ou tarde é dúvida, mesmo que a IA tenha escolhido.
    const vaga = (h) => {
      const n = Number(h.slice(0, 2));
      if (PERIODO.test(t)) return false;
      return (n >= 1 && n <= 6) || (n >= 13 && n <= 18 && !new RegExp(`\\b${n}(?!\\d)`).test(t));
    };
    if (g.horas.some(vaga)) { g.horas = []; falta.add('hora'); }
    // Data no passado, ou que não cai no único dia da semana dito, não entra: o app pergunta.
    if (g.data && !g.recorrencia) {
      const dia = new Date(`${g.data}T00:00:00Z`).getUTCDay();
      if (g.data < hoje || (dias.length === 1 && r.itens.length === 1 && dia !== dias[0])) { g.data = null; falta.add('data'); }
    }
    // Atividade com hora marcada vai para a agenda, mesmo que seja um hábito.
    if (g.tipo === 'objetivo' && g.horas.length) g.tipo = 'compromisso';
    if (r.itens.length === 1 && g.tipo !== 'cancelar') {
      const lida = lerData(frase, hoje);
      if (lida.data && !g.data) { g.data = lida.data; falta.delete('data'); falta.delete('inicio'); }
      else if (lida.data && g.data !== lida.data) { r.opcoes = [lida.data, g.data]; g.data = null; falta.add('data'); }
    }
    if (g.tipo === 'compromisso' && !g.recorrencia) {
      if (!g.data) falta.add('data');
      if (!g.horas.length) falta.add('hora');
      if (g.data && g.horas.length && !g.duracao_min) falta.add('duracao');
    }
    if (g.tipo === 'cancelar') falta.add('item');
    if (g.recorrencia === 'semanal' && !g.dias_semana.length) falta.add('dias');
    if (['mensal', 'trimestral', 'anual'].includes(g.recorrencia) && !g.data) falta.add('inicio');
  }
  r.falta = [...falta];
  return r;
}
