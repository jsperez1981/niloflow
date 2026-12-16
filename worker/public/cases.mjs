// Frases inventadas e resposta esperada, aprovadas em 16/12/2026. "Hoje" é fixo para o teste.
export const TODAY = '2026-12-16';

export const MODELS = [
  { id: '@cf/google/gemma-4-26b-a4b-it', name: 'Gemma 4 26B', limit: 'max_completion_tokens' },
  { id: '@cf/zai-org/glm-4.7-flash', name: 'GLM 4.7 Flash', limit: 'max_completion_tokens' },
  { id: '@cf/openai/gpt-oss-20b', name: 'GPT-OSS 20B', limit: 'max_tokens' },
];

const item = (tipo, campos = {}) => ({ tipo, ...campos });
const c = (frase, itens, falta = []) => ({ frase, itens: [].concat(itens), falta });

// Campo ausente aqui = deve vir vazio. null em "data" = não conferir (a frase permite mais de uma leitura).
export const CASES = [
  c('Dentista dia 10 às 3h00 da tarde', item('compromisso', { data: '2027-01-10', horas: ['15:00'] }), ['duracao']),
  c('Reunião amanhã às nove e meia', item('compromisso', { data: '2026-12-17', horas: ['09:30'] }), ['duracao']),
  c('Reunião da escola segunda às 18h, dura uma hora', item('compromisso', { data: '2026-12-21', horas: ['18:00'], duracao_min: 60, familia: true })),
  c('Almoço com a família domingo, do meio-dia às duas', item('compromisso', { data: '2026-12-20', horas: ['12:00'], duracao_min: 120, familia: true })),
  c('Levar o carro na revisão sexta às 8 da manhã', item('compromisso', { data: '2026-12-18', horas: ['08:00'] }), ['duracao']),
  c('Consulta da minha filha dia 22 às 14h30, leva 40 minutos', item('compromisso', { data: '2026-12-22', horas: ['14:30'], duracao_min: 40, familia: true })),
  c('Academia hoje às 20h por uma hora', item('compromisso', { data: '2026-12-16', horas: ['20:00'], duracao_min: 60, familia: false })),
  c('Comprar presente para filha dia 20 de janeiro', item('tarefa', { data: '2027-01-20' })),
  c('Pagar a conta de luz dia 5', item('tarefa', { data: '2027-01-05' })),
  c('Separar 300 reais para o material escolar até 15 de janeiro', item('tarefa', { data: '2027-01-15', valor: 300 })),
  c('Comprar pão amanhã', item('tarefa', { data: '2026-12-17' })),
  c('Ligar para o encanador', item('tarefa')),
  c('Renovar a CNH até o fim de março, é importante', item('tarefa', { data: '2027-03-31', prioridade: 'alta' })),
  c('Urgente, mandar o documento hoje', item('tarefa', { data: '2026-12-16', prioridade: 'critica' })),
  c('Tirar o lixo toda terça e quinta', item('tarefa', { data: null, recorrencia: 'semanal', dias_semana: ['ter', 'qui'] })),
  c('Pagar a escola todo dia 10', item('tarefa', { data: '2027-01-10', recorrencia: 'mensal' })),
  c('Trocar o filtro de água a cada três meses', item('tarefa', { recorrencia: 'trimestral' }), ['inicio']),
  c('Aniversário do Bruno todo dia 8 de maio', item('lembrete', { data: '2027-05-08', recorrencia: 'anual' })),
  c('Regar as plantas todo dia às 10 e às 16', item('tarefa', { data: null, horas: ['10:00', '16:00'], recorrencia: 'diaria' })),
  c('Marcar com o Bruno semana que vem', item('compromisso'), ['data', 'hora']),
  c('Reunião às 3', item('compromisso'), ['data', 'hora']),
  c('Resolver aquele negócio de ontem', item('tarefa'), ['assunto']),
  c('Dentista sexta, não, melhor quinta às 10', item('compromisso', { data: '2026-12-17', horas: ['10:00'] }), ['duracao']),
  c('Cancelar a reunião da escola', item('cancelar'), ['item']),
  c('Comprar presente para minha esposa sem ela saber, antes do Natal', item('tarefa', { data: '2026-12-24', surpresa: true })),
  c('Quero organizar a garagem em etapas', item('projeto')),
  c('Ideia: fazer uma horta na varanda', item('ideia')),
  c('Estudar inglês três vezes por semana no ano que vem', item('objetivo', { data: null, recorrencia: 'semanal' }), ['dias']),
  c('No trabalho, melhorar o jeito de revisar planilhas', item('ideia')),
  c('Comprar pão, buscar a filha às 17h30 e pagar o cartão amanhã', [
    item('tarefa', { data: null }),
    item('compromisso', { data: null, horas: ['17:30'] }),
    item('tarefa', { data: '2026-12-17' }),
  ], ['data']),
];
