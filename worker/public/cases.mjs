// Frases inventadas e resposta esperada, aprovadas em 16/12/2026. "Hoje" é fixo para o teste.
export const TODAY = '2026-12-16';

export const MODELS = [
  { id: '@cf/google/gemma-4-26b-a4b-it', name: 'Gemma 4 26B', limit: 'max_completion_tokens', extra: { chat_template_kwargs: { enable_thinking: false } } },
];

const item = (tipo, campos = {}) => ({ tipo, ...campos });
const c = (frase, itens, falta = []) => ({ frase, itens: [].concat(itens), falta });

// Da 46 em diante são frases inéditas, escritas antes de qualquer resposta do modelo a elas.
export const NEW_FROM = 45;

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
  c('Levar o cachorro no veterinário sábado às 11', item('compromisso', { data: '2026-12-19', horas: ['11:00'] }), ['duracao']),
  c('Jantar com amigos dia 27 às oito da noite, umas três horas', item('compromisso', { data: '2026-12-27', horas: ['20:00'], duracao_min: 180, familia: false })),
  c('Apresentação do colégio da minha filha terça às 19h', item('compromisso', { data: '2026-12-22', horas: ['19:00'], familia: true }), ['duracao']),
  c('Comprar tinta para a parede no sábado', item('tarefa', { data: '2026-12-19' })),
  c('Entregar o formulário até dia 28', item('tarefa', { data: '2026-12-28' })),
  c('Não é urgente, mas preciso arrumar a torneira', item('tarefa')),
  c('É importante guardar 150 reais para o conserto da geladeira até dia 30', item('tarefa', { data: '2026-12-30', valor: 150, prioridade: 'alta' })),
  c('Reunião sexta às 4', item('compromisso', { data: '2026-12-18' }), ['hora']),
  c('Fazer backup do computador toda sexta', item('tarefa', { data: null, recorrencia: 'semanal', dias_semana: ['sex'] })),
  c('Revisar o seguro do carro todo ano em 3 de fevereiro', item('tarefa', { data: '2027-02-03', recorrencia: 'anual' })),
  c('Consulta segunda, quer dizer, terça às 15h, meia hora', item('compromisso', { data: '2026-12-22', horas: ['15:00'], duracao_min: 30 })),
  c('Aquilo que eu falei com ele, terminar', item('tarefa'), ['assunto']),
  c('Desmarcar o veterinário', item('cancelar'), ['item']),
  c('Quero reformar o quarto aos poucos, começando pela pintura', item('projeto')),
  c('Ideia para o trabalho: um resumo semanal mais curto', item('ideia')),
  c('Lavar o carro todo mês no dia 15', item('tarefa', { data: '2027-01-15', recorrencia: 'mensal' })),
  c('Caminhar todo dia de manhã', item('objetivo', { data: null, recorrencia: 'diaria' })),
  c('Reunião de condomínio quarta que vem às 19h30', item('compromisso', { data: '2026-12-23', horas: ['19:30'] }), ['duracao']),
  c('Devolver o livro na biblioteca depois de amanhã', item('tarefa', { data: '2026-12-18' })),
  c('Cabeleireiro segunda, não, sexta às 9 da manhã, 50 minutos', item('compromisso', { data: '2026-12-18', horas: ['09:00'], duracao_min: 50 })),
  c('Passar na farmácia hoje', item('tarefa', { data: '2026-12-16' })),
  c('Oficina às 5', item('compromisso'), ['data', 'hora']),
  c('Levar minha esposa ao aeroporto dia 2 às 6 da manhã', item('compromisso', { data: '2027-01-02', horas: ['06:00'], familia: true }), ['duracao']),
  c('Pagar 80 reais da lavanderia até sexta', item('tarefa', { data: '2026-12-18', valor: 80 })),
  c('Sem pressa, trocar a lâmpada da varanda', item('tarefa')),
  c('Aula de violão toda segunda às 18h', item('compromisso', { data: null, horas: ['18:00'], recorrencia: 'semanal', dias_semana: ['seg'] })),
  c('Falar com ela sobre aquilo', item('tarefa'), ['assunto']),
  c('Montar um plano para trocar os móveis da sala, por partes', item('projeto')),
  c('Talvez valha a pena criar um caderno de receitas', item('ideia')),
  c('Desmarca a oficina de amanhã', item('cancelar', { data: null }), ['item']),
];
