// Datas como texto AAAA-MM-DD, sempre no fuso de São Paulo.
const FUSO = 'America/Sao_Paulo';
export const DIA = 864e5;
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const hoje = (t = Date.now()) => new Date(t).toLocaleDateString('sv-SE', { timeZone: FUSO });
export const agora = (t = Date.now()) => new Date(t).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const ms = (d) => Date.parse(`${d}T00:00:00Z`);
export const iso = (t) => new Date(t).toISOString().slice(0, 10);
export const somar = (d, n) => iso(ms(d) + n * DIA);
export const diaSemana = (d) => new Date(ms(d)).getUTCDay();
export const ultimoDia = (a, m) => new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
export const minutos = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
export const horaDe = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export function somarMeses(d, n, diaBase) {
  const [a, m, x] = d.split('-').map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + n, 1));
  const [ya, ym] = [alvo.getUTCFullYear(), alvo.getUTCMonth()];
  return iso(Date.UTC(ya, ym, Math.min(diaBase || x, ultimoDia(ya, ym))));
}

export function dataCurta(d, h = hoje()) {
  if (d === h) return 'Hoje';
  if (d === somar(h, 1)) return 'Amanhã';
  if (d === somar(h, -1)) return 'Ontem';
  const [a, m, x] = d.split('-').map(Number);
  return `${x} de ${MESES[m - 1]}${a === Number(h.slice(0, 4)) ? '' : ` de ${a}`}`;
}
export function dataLonga(d, h = hoje()) {
  const s = SEMANA[diaSemana(d)], c = dataCurta(d, h);
  const [, m, x] = d.split('-').map(Number);
  return /^(Hoje|Amanhã|Ontem)$/.test(c) ? `${c}, ${x} de ${MESES[m - 1]}` : `${s[0].toUpperCase()}${s.slice(1)}, ${c}`;
}
export const duracaoTexto = (n) => (n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`);

// Próxima data de uma repetição, depois da data atual.
export function proxima(d, r) {
  if (r.tipo === 'diaria') return somar(d, 1);
  if (r.tipo === 'semanal') {
    if (!r.dias?.length) return somar(d, 7);
    for (let i = 1; i <= 7; i++) if (r.dias.includes(diaSemana(somar(d, i)))) return somar(d, i);
  }
  return somarMeses(d, { mensal: 1, trimestral: 3, anual: 12 }[r.tipo], r.dia);
}
