import { gemini } from './gemini.mjs';
import { revisar } from './revisao.mjs';
import { comparar, organizar, registro } from '../../api/src/ia.mjs';
import { preparar } from '../../app/ia.mjs';
import { prepararComparar, prepararOrganizar } from '../../app/ideias.mjs';
import { CATEGORIAS, COMPARAR6, FRASES6, IDEIAS6, ORGANIZAR6 } from '../public/frases6.mjs';
import { CASES, MODELS, TODAY } from '../public/cases.mjs';

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

// A IA erra conta de calendário. O código entrega as datas prontas.
export function calendar(today, n = 14) {
  const base = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(base + i * 864e5);
    const tag = i === 0 ? ' (hoje)' : i === 1 ? ' (amanhã)' : '';
    return `${d.toISOString().slice(0, 10)} ${DIAS[d.getUTCDay()]}${tag}`;
  }).join('\n');
}

export function prompt(today) {
  return `Você transforma um registro em português do Brasil em JSON. Nunca invente: o que a frase não diz fica null, [] ou false, e o que faltar entra em "falta".

Datas próximas:
${calendar(today)}

Responda somente com um JSON neste formato:
{"itens":[{"tipo":"","titulo":"","data":null,"horas":[],"duracao_min":null,"prioridade":null,"recorrencia":null,"dias_semana":[],"valor":null,"familia":false,"surpresa":false}],"falta":[]}

Regras:
- tipo: compromisso (encontro, consulta, reunião ou atividade com hora marcada), tarefa (algo a fazer, mesmo que se repita, como pagar, limpar ou trocar), lembrete (algo a lembrar), projeto (algo grande em etapas), ideia (pensamento ou melhoria sem compromisso de fazer), objetivo (hábito pessoal ou aprendizado para manter ao longo do tempo, como estudar ou se exercitar), cancelar (pedido para cancelar algo que já existe).
- Um item por ação. "Comprar A e ligar para B" são dois itens, na ordem da frase. As etapas de um projeto não viram itens separados.
- Aniversário e data comemorativa são lembrete. Levar ou buscar alguém ou algo com hora marcada é compromisso.
- data: AAAA-MM-DD, nunca no passado. Mês que já passou neste ano é do ano que vem. "Dia N" é a próxima vez que esse dia do mês acontece. Com "até", é o último dia do prazo. Com "antes de", é o dia anterior. Semana, mês ou ano sem dia certo: null.
- Se a pessoa se corrigir na frase, vale a última versão.
- horas: lista de "HH:MM" em 24 horas. Sem período do dia: de 7 a 12 vale como foi dita; de 1 a 6 é dúvida, então horas fica [] e "hora" entra em falta.
- duracao_min: minutos, só se a frase disser a duração ou o fim.
- prioridade: "urgente" é "critica", "importante" é "alta". Sem essas palavras: null.
- recorrencia: diaria, semanal, mensal, trimestral ou anual, só se a frase disser que repete. Com dia certo, data é a próxima ocorrência.
- dias_semana: seg, ter, qua, qui, sex, sab, dom, só quando repete em dias da semana.
- valor: número em reais, só se dito.
- familia: true se envolve esposa, filha, família ou escola da filha.
- surpresa: true se alguém não pode saber.
- falta, use só estas palavras: "data" (compromisso sem data, ou data que pode valer para mais de um item), "hora" (compromisso sem hora certa), "duracao" (compromisso com data e hora, mas sem duração), "assunto" (a frase fala de "aquilo", "aquele negócio" ou parecido, e não dá para saber do que se trata), "item" (precisa confirmar qual item existente), "inicio" (repete, mas sem data para começar), "dias" (repete em dias da semana que não foram ditos).`;
}

// Aceita os dois formatos de resposta da Cloudflare e ignora texto em volta do JSON.
export function parse(out) {
  const raw = out?.choices?.[0]?.message?.content ?? out?.response ?? '';
  if (raw && typeof raw === 'object') return { json: raw, raw: JSON.stringify(raw) };
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
  try { return { json: JSON.parse(raw.slice(a, b + 1)), raw }; } catch { return { json: null, raw }; }
}

// Três tamanhos de arquivo, para ver quanto a revisão pode ler dentro do limite gratuito.
const CENARIOS = { abertos: 'abertos', '60dias': '60dias', ano: 'ano' };

const reply = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const revisao = url.pathname.match(/^\/api\/revisao-(\w+)$/);
    if (!['/api/run', '/api/etapa6'].includes(url.pathname) && !revisao) return new Response('Não encontrado', { status: 404 });
    if (request.method !== 'POST' || request.headers.get('origin') !== url.origin) return reply({ erro: 'Pedido recusado' }, 403);
    // Etapa 6: mesma instrução e mesma conferência do app, só com as frases fixas.
    if (url.pathname === '/api/etapa6') {
      const i = Number(url.searchParams.get('i')), parte = url.searchParams.get('parte') || 'frases', inicio = Date.now(), f = { frases: FRASES6, comparar: COMPARAR6, organizar: ORGANIZAR6 }[parte]?.[i];
      if (!f) return reply({ erro: 'Frase inválida' }, 400);
      try {
        if (parte === 'comparar') { const e = prepararComparar({ frase: f[0], titulos: IDEIAS6, pessoas: [] }); return reply({ ...await comparar(env, e), vazou: /Beatriz/.test(e.frase), ms: Date.now() - inicio }); }
        if (parte === 'organizar') { const o = prepararOrganizar({ titulo: f.titulo, notas: f.notas.map((texto, n) => ({ id: String(n + 1), texto })), pessoas: [] }); return reply({ ...o.ler(await organizar(env, o.envio)), vazou: /Marcos|2\.000/.test(JSON.stringify(o.envio)), ms: Date.now() - inicio }); }
      } catch (e) { return reply({ erro: e.message }, e.status || 502); }
      const p = preparar({ frase: f[0], categorias: CATEGORIAS, assuntos: [], regras: [], pessoas: [] });
      try { return reply({ ...p.ler(await registro(env, p.envio)), vazou: /Beatriz|Júlia|Marcos|350/.test(p.envio.frase), ms: Date.now() - inicio }); } catch (e) { return reply({ erro: e.message }, e.status || 502); }
    }
    if (revisao) {
      const nome = Object.hasOwn(CENARIOS, revisao[1]) && CENARIOS[revisao[1]];
      if (!nome) return reply({ erro: 'Cenário inválido' }, 400);
      const { registros } = await (await env.ASSETS.fetch(`https://assets.local/dados/${nome}.json`)).json();
      const painel = revisar(registros, TODAY);
      // Serializa o painel inteiro, como no uso real, mas devolve só o resumo.
      return reply({ lidos: registros.length, tamanho_painel: JSON.stringify(painel).length, conflitos: painel.conflitos.length });
    }
    // Só números de uma lista fixa: ninguém usa esta página para mandar texto próprio à IA.
    const m = MODELS[Number(url.searchParams.get('m'))];
    const k = CASES[Number(url.searchParams.get('i'))];
    if (!m || !k) return reply({ erro: 'Frase ou modelo inválido' }, 400);
    const start = Date.now();
    if (m.gemini) {
      if (!env.GEMINI_KEY) return reply({ erro: 'Falta guardar o segredo GEMINI_KEY na Cloudflare' }, 503);
      try {
        const g = await gemini(m, prompt(TODAY), k.frase, env.GEMINI_KEY);
        if (g.limite) return reply(g, 429);
        if (g.erro) return reply(g, 502);
        const { json, raw } = parse({ response: g.texto });
        return reply({ json, raw: json ? undefined : raw.slice(0, 600), ms: Date.now() - start, uso: g.uso, padrao: g.padrao || undefined });
      } catch { return reply({ erro: 'Sem resposta do Gemini', tentar: true }, 502); }
    }
    try {
      const out = await env.AI.run(m.id, {
        messages: [{ role: 'system', content: prompt(TODAY) }, { role: 'user', content: k.frase }],
        temperature: 0,
        [m.limit]: 6000,
        ...m.extra,
      });
      const { json, raw } = parse(out);
      return reply({ json, raw: json ? undefined : raw.slice(0, 600), ms: Date.now() - start, uso: out?.usage ?? null });
    } catch (e) {
      return reply({ erro: String(e?.message ?? e).slice(0, 300) }, 502);
    }
  },
};
