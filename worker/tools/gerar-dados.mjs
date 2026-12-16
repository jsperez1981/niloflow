// Gera um ano de registros inventados: 20 por dia, 7.300 no total. Uso: node tools/gerar-dados.mjs
import fs from 'node:fs';
let s = 20261216;
const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const um = (l) => l[Math.floor(rnd() * l.length)];
const HOJE = Date.UTC(2026, 11, 16), DIA = 864e5;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const coisas = ['Comprar tinta', 'Reunião do bairro', 'Trocar lâmpada', 'Ligar para a oficina', 'Separar documentos', 'Consulta', 'Revisar planilha', 'Pagar conta', 'Organizar armário', 'Levar o carro'];
const cats = ['casa', 'escola', 'saude', 'trabalho', 'carro', 'lazer', null];
const todos = [];
for (let d = 365; d > 0; d--) for (let i = 0; i < 20; i++) {
  const criado = HOJE - d * DIA + Math.floor(rnd() * DIA);
  const recente = rnd() < (d < 15 ? 0.45 : 0.02);
  const data = rnd() < 0.8 ? iso(recente ? HOJE + Math.floor(rnd() * 120 - 5) * DIA : criado + Math.floor(rnd() * 20) * DIA) : null;
  const hora = data && rnd() < 0.4 ? `${String(7 + Math.floor(rnd() * 14)).padStart(2, '0')}:${um(['00', '30'])}` : null;
  todos.push({
    id: `r${todos.length.toString(36).padStart(5, '0')}`, versao: 1 + Math.floor(rnd() * 4), tipo: hora ? 'compromisso' : um(['tarefa', 'tarefa', 'lembrete', 'ideia']),
    titulo: `${um(coisas)} ${todos.length}`, texto: `${um(coisas)}, anotação inventada para medir o tamanho do registro número ${todos.length}`,
    data, hora, duracao_min: hora ? um([30, 60, 120]) : null, prioridade: um([null, null, 'baixa', 'media', 'alta', 'critica']),
    recorrencia: recente && rnd() < 0.15 ? um(['diaria', 'semanal', 'mensal', 'trimestral', 'anual']) : null, categoria: um(cats),
    responsavel: um(['voce', 'voce', 'voce', 'outra', 'app', 'externo']), destino: um(['pessoal', 'pessoal', 'family']),
    estado: recente ? 'aberto' : 'concluido', criado_em: new Date(criado).toISOString(), concluido_em: recente ? null : new Date(Math.min(HOJE, criado + 3 * DIA)).toISOString(),
  });
}
const abertos = todos.filter((r) => r.estado === 'aberto');
const sessenta = todos.filter((r) => r.estado === 'aberto' || Date.parse(r.concluido_em) >= HOJE - 60 * DIA);
for (const [nome, l] of [['abertos', abertos], ['60dias', sessenta], ['ano', todos]]) {
  fs.writeFileSync(new URL(`../public/dados/${nome}.json`, import.meta.url), JSON.stringify({ schema: 1, registros: l }));
  console.log(nome, l.length);
}
