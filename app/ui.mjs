// Início, registro, detalhe, edição, conflito e ajustes. Quadro, busca e histórico ficam em consultas.mjs.
import * as banco from './dados.mjs';
import { CALENDARIOS, cabeNoApp, valeAgenda } from './agenda.mjs';
import { agendaDe, entender } from './entender.mjs';
import { daIA, parecidos, sugestoes, textoRegra } from './ia.mjs';
import { cabe, ideias, MAX_NOTAS, notasDe, organizacaoDe, podeEntrar, textoNota, visiveis } from './ideias.mjs';
import { abertos, AGENDAS, ANDAMENTO, andamento, categorias, chaveConflito, conflitos, dinheiro, doGrupo, faltaDepois, GRUPOS, historico, oQueMudou, pendencias, pergunta, planoDoDia, podeDepender, PRIORIDADES, QUEM, repeteTexto, REPETE, responder, TIPOS, trava } from './regras.mjs';
import { ler, LIMITE, montar, juntar } from './copia.mjs';
import { igual, voltar } from './juncao.mjs';
import { agendar, configurar, disponivel, lerCopia, ligar, listarCopias, NOVO_ENDERECO, nuvem, organizar, sair, zerar, sincronizar, situacao, tirarAviso, valeApp } from './nuvem.mjs';
import { telaArquivo, telaBusca, telaHistorico, telaQuadro } from './consultas.mjs';
import { AJUSTES, bt, el, ESTADO, icone, ir, linhaItem, linkBt, LUPA, MAIS, MIC, minuscula, momento, quandoTexto, svg, TIRAR, topo as topoBase, duasLinhas } from './pecas.mjs';
import { agora, dataCurta, dataLonga, duracaoTexto, hoje, SEMANA } from './tempo.mjs';

const VERSAO = '0.11';
const tela = document.getElementById('tela'), caixaAviso = document.getElementById('aviso'), dialogo = document.getElementById('pergunta');
let todos = [], itens = [], todasPendencias = false, origem = '#/';
// "todos" é o que está guardado; "itens" é o que aparece: a anotação juntada fica dentro da ideia dela.
async function reler() { todos = await banco.todos(); itens = visiveis(todos); }
// No detalhe, Voltar leva para a tela de onde você veio.
const topo = (titulo, sub, volta = '#/') => topoBase(titulo, sub, volta);

// Avisos curtos embaixo. Com ação, ficam mais tempo na tela.
let relogio;
function avisar(texto, acao, aoTocar) {
  clearTimeout(relogio);
  caixaAviso.querySelector('.passa')?.remove();
  const n = el('div', { class: 'passa', 'data-em': Date.now() }, el('span', {}, texto), acao && bt(acao, '', () => { n.remove(); aoTocar(); }));
  caixaAviso.append(n);
  relogio = setTimeout(() => n.remove(), acao ? 8000 : 4000);
}
function confirmar(titulo, texto, sim, cor = 'coral') {
  return new Promise((ok) => {
    const fim = (v) => { dialogo.close(); ok(v); };
    dialogo.oncancel = () => ok(false);
    dialogo.replaceChildren(el('h2', {}, titulo), el('p', {}, texto), el('div', { class: 'lado' }, bt('Voltar', '', () => fim(false)), bt(sim, cor, () => fim(true))));
    dialogo.showModal();
  });
}

// Toda gravação passa por aqui: se falhar, a pessoa fica sabendo e a tela não finge que deu certo.
let gravando = false;
async function gravar(f) {
  if (gravando) return undefined;
  gravando = true;
  try { const r = await f(); await reler(); agendar(); return r ?? true; } catch (e) { avisar(`Não gravou (${e?.name || 'erro'}). Tente de novo.`); return undefined; } finally { gravando = false; }
}
const comResumo = (a, b) => oQueMudou(a, b, hoje());
const fixar = (x, campos) => [...new Set([...(x.fixos || []), ...campos])]; // o que você decidiu, a revisão automática não troca

// "fim" leva até a borda de baixo; sem ele, o rio para no meio do caminho para o próximo ponto.
function caminhoRio(n, alto, borda = 40, fim = true, esq = 14, dir = 42) {
  const x = (i) => (i % 2 ? dir : esq), meio = (esq + dir) / 2;
  let d = `M${meio} 0C${meio} ${borda / 2} ${esq} ${borda / 2} ${esq} ${borda}`;
  for (let i = 1; i < n; i++) { const y = borda + i * alto, m = y - alto / 2; d += `C${x(i - 1)} ${m} ${x(i)} ${m} ${x(i)} ${y}`; }
  const y = borda + (n - 1) * alto;
  const a = x(n - 1), b = x(n), m = y + alto / 2;
  return fim ? `${d}C${a} ${y + borda * 0.6} ${meio} ${y + borda * 0.6} ${meio} ${y + borda}` : `${d}C${a} ${(y + m) / 2} ${(3 * a + b) / 4} ${(y + 3 * m) / 4} ${(a + b) / 2} ${m}`;
}

function rioDoDia(plano, emConflito) {
  const alto = 80, n = plano.length, t = agora();
  const passou = (x) => x.estado === 'concluido' || (x.hora && x.hora < t);
  let ultimo = -1;
  plano.forEach((x, i) => { if (passou(x) && ultimo === i - 1) ultimo = i; });
  const proximo = plano.findIndex((x) => x.estado === 'aberto' && x.hora && x.hora >= t);
  const rio = svg('svg', { 'aria-hidden': 'true', width: 56, height: n * alto, viewBox: `0 0 56 ${n * alto}`, fill: 'none' });
  const traco = (d, cor, largura = 16) => svg('path', { d, stroke: cor, 'stroke-width': largura, 'stroke-linecap': 'round' });
  rio.append(traco(caminhoRio(n, alto), '#E6DEFF'));
  if (ultimo >= 0) rio.append(traco(caminhoRio(ultimo + 1, alto, 40, ultimo === n - 1), '#A18CDB'));
  plano.forEach((x, i) => {
    const c = { cx: i % 2 ? 42 : 14, cy: 40 + i * alto };
    rio.append(emConflito.has(x.id) ? svg('circle', { ...c, r: 11, fill: '#241B38', stroke: '#FF9C86', 'stroke-width': 5 }) : svg('circle', { ...c, r: 5, fill: i <= ultimo ? '#241B38' : '#574680' }));
  });
  return el('section', { class: 'rio', 'aria-label': 'Plano de hoje' }, rio, plano.map((x, i) => {
    const feito = x.estado === 'concluido', bate = emConflito.get(x.id), fora = x.externo && (x.externo === 'family' ? 'No Family' : 'Na sua agenda');
    const sub = fora && !bate ? [fora, x.hora ? duracaoTexto(x.duracao_min) : x.horaLivre ? `${x.horaLivre}, livre` : 'dia inteiro'].join(', ') : feito ? 'Feito' : bate ? `Tem conflito às ${bate}` : pergunta(x, hoje()) ? pergunta(x, hoje()).texto : x.hora ? [x.duracao_min && duracaoTexto(x.duracao_min), x.categoria].filter(Boolean).join(', ') || (x.prazo ? 'Prazo' : '') : 'Sem horário';
    return el(fora ? 'div' : 'a', { class: `vez${feito ? ' feito' : ''}${i === proximo ? ' agora' : ''}`, ...(fora ? {} : { href: `#/item/${x.id}` }) }, el('b', {}, x.hora || 'Hoje'), el('span', {}),
      el('span', {}, el('span', { class: 'nome' }, x.titulo), sub && el('small', { class: bate && !feito ? 'bate' : '' }, sub)),
      x.prioridade && el('em', { class: !feito && (x.prioridade === 'alta' || x.prioridade === 'critica') ? 'alta' : '' }, PRIORIDADES[x.prioridade]));
  }));
}

const conf = (k, padrao) => nuvem.config[k]?.v ?? padrao;
const iaLigada = () => conf('ia', true);
const iaLendo = () => (iaLigada() && nuvem.ate && ['ok', 'enviando'].includes(nuvem.situacao) && nuvem.ia.volta <= Date.now() ? itens.filter((x) => x.estado === 'aberto' && x.ia === 'fila' && x.frase).length : 0);
const novasCategorias = () => sugestoes(itens, conf('recusadas', []));
async function aprovarCategoria(s) {
  const ids = s.itens.map((x) => x.id);
  if (!await gravar(() => banco.alterarVarios(ids, (a) => ({ categoria: s.nome, assunto: null, fixos: fixar(a, ['categoria']) }), `Categoria: ${s.nome}`))) return;
  avisar(`Categoria ${s.nome} criada com ${ids.length} itens`, 'Desfazer', async () => { if (await gravar(() => banco.alterarVarios(ids, (a) => ({ categoria: null, assunto: s.nome, fixos: (a.fixos || []).filter((f) => f !== 'categoria') }), 'Categoria desfeita'))) desenhar(); });
  desenhar();
}
const recusarCategoria = async (s) => { await configurar('recusadas', (l = []) => [...l, s.nome]); avisar(`Certo, não sugiro mais ${s.nome}`); desenhar(); };
const cartaoCategoria = (s) => el('section', { class: 'sugestao' }, el('div', { class: 'linha', style: 'padding:0' }, duasLinhas(`Criar a categoria ${s.nome}?`, `${s.itens.length} itens falam disso. Nenhuma categoria atual combina.`), bt('Aprovar', 'ambar', () => aprovarCategoria(s))), el('div', { class: 'lado', style: 'margin-top:10px' }, linkBt('Ver os itens', '', `#/assunto/${encodeURIComponent(s.nome)}`), bt('Não criar', '', () => recusarCategoria(s))));

const ondeEstao = () => (nuvem.situacao === 'parado' ? 'Só neste iPhone' : 'Neste iPhone e no Drive');
const comAgenda = () => [...itens, ...nuvem.eventos];
// Quantos registros mudaram depois do último envio completo.
const esperando = () => itens.filter((x) => x.alterado_em > nuvem.ate).length;
function textoNuvem() {
  const n = esperando(), fila = n === 1 ? '1 registro para enviar' : `${n} registros para enviar`;
  if (nuvem.situacao === 'parado') return 'Salvo só neste iPhone';
  if (nuvem.situacao === 'entrar') return 'Salvo no iPhone. Entre no Google de novo';
  if (nuvem.situacao === 'offline') return n ? `Sem internet, ${fila}` : 'Sem internet. Tudo já está no Drive';
  if (nuvem.situacao === 'erro') return 'Salvo no iPhone. O Drive não respondeu';
  if (nuvem.situacao === 'enviando') return nuvem.ate ? 'Conferindo com o Drive' : 'Enviando ao Drive';
  return n ? fila : `Salvo no iPhone e no Drive às ${agora(nuvem.ate)}`;
}

function telaInicio() {
  const h = hoje(), plano = planoDoDia(comAgenda(), h), bate = new Map(), pend = [...(nuvem.situacao === 'entrar' ? [{ tipo: 'nuvem', titulo: 'Entrar no Google de novo', quem: 'Com você. O envio ao Drive e a agenda estão parados' }] : []), ...nuvem.avisos.map((v) => ({ v, x: itens.find((i) => i.id === v.item) })).filter((p) => p.x?.estado === 'aberto').map((p) => ({ ...p, tipo: 'agenda', titulo: p.x.titulo, quem: `Com você. ${avisoTexto(p.v)}` })), ...itens.filter((x) => x.estado === 'aberto' && alvos(x).length).map((x) => ({ x, tipo: 'agenda', titulo: x.titulo, quem: 'Com você. Qual item excluir?' })), ...itens.filter(alvoJuntar).map((x) => ({ x, tipo: 'agenda', titulo: x.titulo, quem: `Com você. É parte de "${alvoJuntar(x).titulo}"?` })), ...pendencias(itens, h, nuvem.eventos), ...novasCategorias().map((s) => ({ tipo: 'categoria', s, titulo: `Criar a categoria ${s.nome}?`, quem: `Com você, ${s.itens.length} itens parecidos` })), ...(conf('propostas', []).length ? [{ tipo: 'regra', titulo: conf('propostas', []).length === 1 ? 'A IA propôs 1 regra' : `A IA propôs ${conf('propostas', []).length} regras`, quem: 'Com você. Só vale se você aprovar' }] : [])];
  for (const [a, b] of conflitos(comAgenda())) { const t = b.hora; bate.set(a.id, t); bate.set(b.id, t); }
  const botao = (p) => (p.tipo === 'nuvem' ? linkBt('Abrir', '', '#/ajustes') : p.tipo === 'regra' ? linkBt('Ver', '', '#/regras') : p.tipo === 'categoria' ? bt('Aprovar', '', () => aprovarCategoria(p.s)) : p.tipo === 'conflito' ? linkBt('Resolver', 'coral', `#/conflito/${p.a.id}/${p.b.id}`) : linkBt(p.tipo === 'pergunta' || p.tipo === 'agenda' ? 'Responder' : 'Abrir', '', `#/item/${p.x.id}`));
  const mostra = todasPendencias ? pend : pend.slice(0, 4), resto = pend.length - mostra.length;
  const d = dataLonga(h).replace('Hoje, ', ''), dia = SEMANA[new Date(`${h}T12:00:00Z`).getUTCDay()];
  return el('div', { class: 'inicio', style: 'display:contents' },
    el('header', { class: 'topo', style: 'align-items:flex-start;gap:8px' }, el('div', {}, el('h1', { tabindex: -1, style: 'font-size:22px' }, `${dia[0].toUpperCase()}${dia.slice(1)}, ${d}`), el('p', { class: 'apoio nuvem', style: 'margin-top:6px' }, textoNuvem())), el('div', { class: 'icones' }, el('a', { class: 'redondo', href: '#/busca', 'aria-label': 'Buscar' }, icone(LUPA)), el('a', { class: 'redondo', href: '#/ajustes', 'aria-label': 'Ajustes' }, icone(AJUSTES)))),
    plano.length ? rioDoDia(plano, bate) : el('section', { class: 'vazio' }, el('p', { class: 'nome' }, 'Nada para hoje'), el('p', { class: 'apoio', style: 'margin-top:4px' }, abertos(itens).length ? 'O que você tem para depois está na visão geral.' : 'Toque em Novo registro e fale ou escreva o que precisa fazer.')),
    pend.length > 0 && el('section', { class: 'painel', style: 'flex:none;padding-bottom:10px' }, el('h2', { style: 'margin-bottom:4px' }, pend.length === 1 ? '1 pendência' : `${pend.length} pendências`),
      mostra.map((p) => el('div', { class: 'linha' }, duasLinhas(p.titulo, p.quem), botao(p))),
      resto > 0 && bt(resto === 1 ? 'Ver mais 1' : `Ver mais ${resto}`, 'largo', () => { todasPendencias = true; desenhar(); }, { style: 'margin:6px 0' })),
    el('section', { class: 'numeros' }, el('h2', {}, 'Visão geral'),
      [...['proximos', 'provisionados', 'recorrentes'].map((g) => [doGrupo(itens, g, h).length, GRUPOS[g][0], `#/lista/${g}`]),
        [categorias(itens).filter(([c]) => c).length, 'Categorias', '#/quadro'], [doGrupo(itens, 'provisorios', h).length, GRUPOS.provisorios[0], '#/lista/provisorios'], [historico(itens, h).total, 'Concluídos', '#/historico']]
        .map(([n, nome, href]) => el('a', { href }, el('b', {}, String(n)), el('span', {}, nome)))),
    el('div', { class: 'lado', style: 'padding:6px 20px 12px' }, linkBt('Quadro', '', '#/quadro'), linkBt('Histórico', '', '#/historico')),
    el('div', { class: 'fixo' }, linkBt('Novo registro', 'ambar largo', '#/novo')));
}

const esperaVoce = (x) => x.estado === 'aberto' && (nuvem.avisos.some((a) => a.item === x.id) || alvos(x).length > 0 || !!alvoJuntar(x) || !!pergunta(x, hoje()));
// "Cancelar a reunião": os itens que ainda existem e parecem ser o alvo.
const alvos = (x) => (x.cancelar || []).map((id) => itens.find((i) => i.id === id)).filter((i) => i?.estado === 'aberto');
function questaoCancelar(x, depois) {
  const l = alvos(x);
  if (!l.length || x.estado !== 'aberto') return null;
  const excluir = async (alvo) => {
    const antes = x.estado;
    if (!await gravar(() => banco.alterarVarios([alvo.id, x.id], () => ({ estado: 'excluido', cancelar: null }), (a) => (a.id === x.id ? 'Pedido atendido' : 'Excluído a seu pedido')))) return;
    avisar(`${alvo.titulo}: excluído`, 'Desfazer', async () => { if (await gravar(() => banco.alterarVarios([alvo.id, x.id], (a) => (a.id === x.id ? { estado: antes, cancelar: x.cancelar } : { estado: antes }), 'Exclusão desfeita'))) desenhar(); });
    depois({ ...x, estado: 'excluido', cancelar: null });
  };
  return { texto: l.length === 1 ? 'Excluir este item?' : 'Qual você quer excluir?', caixa: el('div', { class: 'escolhas' }, l.map((i) => bt(`${i.titulo}, ${minuscula(quandoTexto(i))}`, '', () => excluir(i))), bt('Nenhum, é uma tarefa', 'contorno', async () => { const n = await gravar(() => banco.alterar(x.id, () => ({ cancelar: null }), 'Ficou como tarefa')); if (n) depois(n); })) };
}
// "Parece parte de...": só pergunta enquanto as duas continuam abertas e dá para juntar.
const alvoJuntar = (x) => (x.juntar && podeEntrar(x) && itens.find((i) => i.id === x.juntar && i.estado === 'aberto')) || null;
async function juntar1(ids, alvo) {
  const antes = await gravar(() => banco.juntarNotas(ids, alvo.id));
  if (antes) avisar(`${ids.length === 1 ? 'Juntei' : `Juntei ${ids.length} anotações`} em ${alvo.titulo}`, 'Desfazer', async () => { if (await gravar(() => banco.separarNotas(antes))) desenhar(); });
  return antes;
}
function questaoJuntar(x, depois) {
  const alvo = alvoJuntar(x);
  if (!alvo) return null;
  return { texto: `Parece parte de "${alvo.titulo}". Juntar?`, caixa: el('div', { class: 'opcoes' }, bt('Juntar', '', async () => { if (await juntar1([x.id], alvo)) depois({ ...x, estado: 'excluido', junto_de: alvo.id }); }), bt('Deixar separado', '', async () => { const n = await gravar(() => banco.alterar(x.id, () => ({ juntar: null }), 'Ficou separada')); if (n) depois(n); })) };
}
const todaQuestao = (x, depois) => questaoAgenda(x, depois) || questaoCancelar(x, depois) || questaoJuntar(x, depois) || questao(x, depois);
const avisoTexto = (v) => (v.tipo === 'sumiu' ? `Foi apagado na agenda ${CALENDARIOS[v.cal]}` : `Mudou na agenda ${CALENDARIOS[v.cal]}`);
// O que foi mexido direto no Google: o app pergunta e não recria sozinho.
function questaoAgenda(x, depois) {
  const v = nuvem.avisos.find((a) => a.item === x.id);
  if (!v || x.estado !== 'aberto') return null;
  const e = v.evento, la = v.tipo === 'mudou' && [e.titulo !== x.titulo && `"${e.titulo}"`, e.data !== x.data && minuscula(dataCurta(e.data)), e.hora !== x.hora && (e.hora || 'dia inteiro'), e.duracao_min !== x.duracao_min && e.duracao_min && duracaoTexto(e.duracao_min)].filter(Boolean).join(', ');
  const fazer = async (f) => { try { await f(); depois(); } catch (er) { avisar(er.tipo === 'offline' ? 'Sem internet. Responda quando ela voltar.' : 'A agenda não respondeu. Tente de novo.'); } };
  const local = (m, resumo) => fazer(async () => { if (await gravar(() => banco.alterar(x.id, m, resumo))) await tirarAviso(v); });
  const botoes = v.tipo === 'mudou'
    ? [cabeNoApp(e) && bt('Vale o da agenda', '', () => local((a) => { const m = valeAgenda(a, e); return { ...m, fixos: fixar(a, ['titulo', 'data', 'hora', 'duracao_min']) }; }, comResumo)), bt('Vale o do app', '', () => fazer(() => valeApp(v)))]
    : [bt('Criar de novo', '', () => fazer(() => valeApp(v))), bt('Deixar só no app', '', () => local(() => ({ agenda: 'nenhuma' }), comResumo))];
  return { texto: v.tipo === 'mudou' ? `${avisoTexto(v)}: ${la || 'outro valor'}. O que vale?` : `${avisoTexto(v)}. E agora?`, caixa: el('div', { class: 'opcoes' }, botoes) };
}

// Botões de resposta em um toque, para o que ficou faltando.
function questao(x, depois) {
  const p = pergunta(x, hoje());
  if (!p) return null;
  const enviar = async (v) => {
    if (p.campo === 'dividir' && v === 'sim') {
      const novos = await gravar(() => banco.dividir(x.id, p.lista.map((t) => ({ ...entender(t, hoje(), agora()), frase: t, ia: 'fila', categoria: x.categoria || null }))));
      if (novos) { avisar(`Separei em ${novos.length} itens`); depois({ ...x, estado: 'excluido', dividir: null, falta: [] }); }
      return;
    }
    const novo = await gravar(() => banco.alterar(x.id, (a) => { const m = responder(a, p.campo, v, hoje()); return { ...m, fixos: fixar(a, Object.keys(m).filter((k) => k !== 'falta' && k !== 'opcoes')) }; }, comResumo));
    if (novo) depois(novo);
  };
  const caixa = el('div', {}), escolhidos = new Set();
  const opcoes = p.opcoes.map(([t, v]) => bt(t, '', (e) => {
    if (!p.varios) { enviar(v); return; }
    if (!escolhidos.delete(v)) escolhidos.add(v);
    e.currentTarget.setAttribute('aria-pressed', escolhidos.has(v));
  }, p.varios ? { 'aria-pressed': 'false' } : {}));
  if (p.varios) opcoes.push(bt('Pronto', 'ambar', () => { if (escolhidos.size) enviar([...escolhidos]); else avisar('Escolha pelo menos um dia.'); }));
  if (p.outro) opcoes.push(bt('Outro', '', () => {
    const campo = el('input', { type: p.outro, 'aria-label': p.texto, ...(p.outro === 'number' ? { min: 1, max: 1440, inputmode: 'numeric', placeholder: 'Minutos' } : {}) });
    const ok = () => { const v = campo.value, n = Number(v); if (!v || (p.outro === 'number' && !(Number.isInteger(n) && n >= 1 && n <= 1440))) { avisar(p.outro === 'number' ? 'Escreva os minutos, de 1 a 1440.' : 'Escolha antes de confirmar.'); return; } enviar(v); };
    caixa.replaceChildren(el('div', { class: 'outro' }, campo, bt('Confirmar', 'ambar', ok)));
    campo.focus();
  }));
  if (p.lista) caixa.append(el('ul', { class: 'partes' }, p.lista.map((t) => { const e = entender(t, hoje(), agora()); return el('li', {}, e.titulo, e.data || e.hora ? el('span', {}, `, ${minuscula(quandoTexto(e))}`) : null); })));
  caixa.append(el('div', { class: `opcoes${p.varios ? ' dias' : ''}` }, opcoes));
  return { texto: p.texto, caixa };
}

const rascunho = { ler() { try { return localStorage.getItem('niloflow-rascunho') || ''; } catch { return ''; } }, gravar(t) { try { if (t) localStorage.setItem('niloflow-rascunho', t); else localStorage.removeItem('niloflow-rascunho'); } catch {} } };

function telaNovo() {
  const campo = el('textarea', { id: 'texto', maxlength: 2000, oninput: () => rascunho.gravar(campo.value) });
  campo.value = rascunho.ler();
  const andamento = el('p', { class: 'apoio', role: 'status', style: 'margin:10px 0 14px;font-size:15px' }, 'Confira o texto. Nada é salvo antes do seu toque.');
  // O ditado é o do teclado do iPhone. O app só abre o teclado, com o cursor no fim do texto.
  const mic = bt('', 'lilas largo', () => {
    campo.focus();
    campo.setSelectionRange(campo.value.length, campo.value.length);
    andamento.textContent = 'Toque no microfone do teclado e fale.';
  });
  mic.append(icone(MIC), el('span', {}, 'Falar'));
  const salvar = bt('Salvar registro', 'ambar largo', async () => {
    const texto = campo.value.trim().replace(/\s+/g, ' ');
    if (!texto) { andamento.textContent = 'Escreva ou fale algo antes de salvar.'; return; }
    salvar.disabled = true;
    const novo = await gravar(() => { const parecido = parecidos(texto, itens).map((x) => x.id); return banco.criar({ ...entender(texto, hoje(), agora()), frase: texto, ia: 'fila', ...(parecido.length ? { cancelar: parecido } : {}) }, 'Criado'); });
    salvar.disabled = false;
    if (!novo) return;
    campo.value = ''; rascunho.gravar('');
    andamento.textContent = `Salvo: ${novo.titulo}${novo.data ? `, ${minuscula(quandoTexto(novo))}` : ''}.`;
    navigator.storage?.persist?.().catch(() => {});
    pintar(novo.id);
  }, { style: 'margin-top:10px' });
  const painel = el('section', { class: 'painel chega' });
  const lendo = el('p', { class: 'lendo', role: 'status' });
  const pintarLendo = () => { const n = iaLendo(); lendo.hidden = !n; lendo.textContent = n ? `A IA está lendo ${n === 1 ? 'o registro' : `${n} registros`}. Se tiver pergunta, aparece aqui.` : ''; };
  function pintar(primeiro) {
    pintarLendo();
    const l = abertos(itens).filter(esperaVoce).sort((a, b) => (b.id === primeiro) - (a.id === primeiro) || b.criado_em - a.criado_em);
    const novos = itens.filter((x) => x.estado === 'aberto').sort((a, b) => b.criado_em - a.criado_em).slice(0, 3);
    if (l.length) {
      painel.replaceChildren(el('h2', {}, 'Só falta um toque'), el('p', { class: 'apoio', style: 'margin:4px 0 14px;font-size:15px' }, 'Já estão salvos. Responda para completar.'), ...l.map((x) => { const q = todaQuestao(x, (n) => { if (!n || n.estado !== 'aberto') { pintar(); return; } avisar(esperaVoce(n) ? 'Anotado. Falta mais uma resposta.' : `Pronto: ${n.titulo}, ${minuscula(quandoTexto(n))}`); pintar(n.id); }); return el('div', { class: 'questao' }, el('a', { href: `#/item/${x.id}` }, duasLinhas(`${x.titulo}${x.data || x.hora ? `, ${minuscula(quandoTexto(x))}` : ''}`, q.texto)), q.caixa); }));
    } else painel.replaceChildren(el('h2', { style: 'margin-bottom:6px' }, novos.length ? 'Últimos registros' : 'Exemplos'), ...(novos.length ? novos.map((x) => linhaItem(x, esperaVoce(x))) : ['Dentista dia 10 às 15h, uma hora', 'Comprar pão amanhã', 'Tirar o lixo toda terça e quinta'].map((t) => el('p', { class: 'apoio', style: 'padding:8px 0;font-size:15px' }, t))));
  }
  pintar();
  painel.addEventListener('lendo', pintarLendo);
  painel.addEventListener('chegou', () => pintar()); // resposta da IA ou da agenda, sem mexer no que você escreve
  return el('div', { style: 'display:contents' }, topo('Novo registro'), el('section', { style: 'padding:4px 20px 22px' }, el('label', { for: 'texto', style: 'margin:0 0 8px' }, 'Fale ou digite'), campo, andamento, mic, salvar, lendo), painel);
}

function telaLista(g) {
  if (!GRUPOS[g]) return telaInicio();
  const l = doGrupo(itens, g, hoje()), [nome, sub] = GRUPOS[g];
  return el('div', { style: 'display:contents' }, topo(nome, sub, g === 'excluidos' ? '#/ajustes' : '#/'), el('section', { class: 'bloco lista', style: 'padding-bottom:40px' }, l.length ? l.map((x) => linhaItem(x, esperaVoce(x))) : el('p', { class: 'apoio', style: 'font-size:16px' }, 'Nada aqui agora.')));
}

// Versões do item. Refeita sozinha quando uma etapa muda, sem mexer no resto da tela.
async function secaoVersoes(id, todas = false) {
  const l = await banco.versoes(id), alto = 76, vs = todas || l.length <= 5 ? l : l.slice(0, 4);
  const rio = svg('svg', { 'aria-hidden': 'true', width: 44, height: vs.length * alto, viewBox: `0 0 44 ${vs.length * alto}`, fill: 'none' }, svg('path', { d: caminhoRio(vs.length, alto, 38, true, 12, 32), stroke: '#A18CDB', 'stroke-width': 14, 'stroke-linecap': 'round' }));
  vs.forEach((v, i) => rio.append(svg('circle', { cx: i % 2 ? 32 : 12, cy: 38 + i * alto, ...(i ? { r: 4, fill: '#241B38' } : { r: 9, fill: '#30254A', stroke: '#E6DEFF', 'stroke-width': 5 }) })));
  const restaurar = async (v) => {
    const ok = await gravar(() => banco.alterar(id, () => ({ andamento: null, depende_de: null, etapas: null, duvidas: null, juntar: null, junto_de: null, ...v.item, ...(v.item.estado === 'excluido' ? { estado: 'aberto' } : {}) }), `Voltou para a versão ${v.versao}`));
    if (ok) { avisar('Restaurado. A versão anterior continua na lista.'); desenhar(); }
  };
  const caixa = el('div', { 'data-total': l.length }, el('div', { class: 'versoes' }, rio, vs.map((v, i) => el('div', { class: 'linha versao' }, duasLinhas(v.resumo, `${momento(v.em)}, ${{ 'o app': 'pelo app', 'a agenda': 'pela agenda', 'a IA': 'pela IA' }[v.por] || `por ${v.por}`}${i ? '' : '. Versão atual'}`), i > 0 && bt('Restaurar', '', () => restaurar(v), { style: 'padding:0 12px', 'aria-label': `Restaurar versão ${v.versao}` })))));
  if (vs.length < l.length) caixa.append(bt(`Ver as outras ${l.length - vs.length}`, 'largo', async () => caixa.replaceChildren(...(await secaoVersoes(id, true)).childNodes), { style: 'margin-top:8px' }));
  return caixa;
}

// Etapas: marcar, incluir e tirar. O campo continua aberto para escrever várias seguidas.
function secaoEtapas(id, mudou) {
  const lista = el('div', {}), conta = el('span', { class: 'apoio', style: 'font-size:15px' });
  const campo = el('input', { type: 'text', maxlength: 200, 'aria-label': 'Nova etapa', placeholder: 'Nova etapa', enterkeyhint: 'done', autocomplete: 'off' });
  const atual = () => itens.find((i) => i.id === id)?.etapas || [];
  const mexer = async (f, resumo) => { if (!await gravar(() => banco.alterar(id, (a) => ({ etapas: f(a.etapas || []) }), resumo))) return false; pintar(); mudou(); return true; };
  function pintar() {
    const l = atual();
    conta.textContent = l.length ? `${l.filter((e) => e.feita).length} de ${l.length}` : '';
    lista.replaceChildren(...l.map((e) => el('div', { class: 'etapa' },
      el('button', { type: 'button', class: 'marca', role: 'checkbox', 'aria-checked': String(e.feita), onclick: () => mexer((t) => t.map((i) => (i.id === e.id ? { ...i, feita: !e.feita } : i)), `${e.feita ? 'Etapa reaberta' : 'Etapa feita'}: ${e.texto}`) }, el('i', { 'aria-hidden': 'true' }, e.feita && icone('M4 10.5l4 4 8-9')), el('span', {}, e.texto)),
      el('button', { type: 'button', class: 'tirar', 'aria-label': `Tirar a etapa ${e.texto}`, onclick: () => mexer((t) => t.filter((i) => i.id !== e.id), `Etapa tirada: ${e.texto}`) }, icone(TIRAR)))));
  }
  pintar();
  const form = el('form', { class: 'outro', onsubmit: async (ev) => {
    ev.preventDefault();
    const t = campo.value.trim().replace(/\s+/g, ' ');
    if (!t) return;
    campo.value = '';
    if (!await mexer((l) => [...l, { id: banco.novoId(), texto: t, feita: false }], `Etapa nova: ${t}`)) campo.value = t;
  } }, campo, el('button', { class: 'bt', 'aria-label': 'Incluir etapa' }, icone(MAIS)));
  return el('section', { class: 'bloco' }, el('h2', { style: 'font-size:16px;display:flex;gap:8px;align-items:baseline' }, 'Etapas', conta), lista, form);
}

async function telaItem(id) {
  const x = itens.find((i) => i.id === id);
  if (!x) return el('div', { style: 'display:contents' }, topo('Item não encontrado', null, origem), el('p', { class: 'bloco apoio' }, 'Ele pode ter sido apagado.'));
  let versoes = await secaoVersoes(id);
  const aberto = x.estado === 'aberto', q = aberto && todaQuestao(x, (n) => (n?.junto_de && n.estado === 'excluido' ? ir(`#/item/${n.junto_de}`) : itens.find((i) => i.id === id)?.estado === 'excluido' ? ir(origem) : desenhar())), preso = aberto && trava(x, itens);
  const linha = (a, b) => b && el('div', {}, el('dt', {}, a), el('dd', {}, b));
  const bate = conflitos(comAgenda()).filter((p) => p.some((i) => i.id === id)).map(([a, b]) => { const o = a.id === id ? b : a; return el('div', { class: 'bate-aviso linha' }, duasLinhas(`Bate com ${o.titulo}`, `${dataCurta(o.data)}, às ${o.hora}`), linkBt('Resolver', 'coral', `#/conflito/${a.id}/${b.id}`)); });
  const refazerVersoes = async () => { const nova = await secaoVersoes(id); versoes.replaceWith(nova); versoes = nova; };
  const concluir = async () => {
    const eu = itens.find((i) => i.id === id), faltam = (eu.etapas || []).filter((e) => !e.feita).length, motivos = [preso && `depende de "${preso.titulo}", que ainda está a fazer`, faltam && (faltam === 1 ? 'tem 1 etapa a fazer' : `tem ${faltam} etapas a fazer`)].filter(Boolean);
    if (motivos.length && !await confirmar('Concluir mesmo assim?', `Este item ${motivos.join(' e ')}.`, 'Concluir', 'ambar')) return;
    const r = await gravar(() => banco.concluir(id, hoje()));
    if (r) { avisar(r.vez ? `Feito. Próxima: ${minuscula(dataCurta(r.item.data))}` : 'Concluído', 'Desfazer', async () => { if (await gravar(() => banco.desfazerConclusao(r))) desenhar(); }); ir(origem); }
  };
  const estado = async (m, resumo, aviso, sair) => { if (await gravar(() => banco.alterar(id, () => m, resumo))) { if (sair) { avisar(aviso, 'Desfazer', async () => { if (await gravar(() => banco.alterar(id, () => ({ estado: x.estado }), 'Exclusão desfeita'))) desenhar(); }); ir(origem); } else { avisar(aviso); desenhar(); } } };
  const apagar = async () => {
    const juntas = x.juntas?.length || 0, vezes = itens.filter((i) => i.vez_de === id).length, n = Number(versoes.dataset.total);
    if (!await confirmar('Apagar definitivamente?', `"${x.titulo}" some deste iPhone com ${n === 1 ? 'a sua versão' : `as ${n} versões`}${vezes ? ` e ${vezes === 1 ? 'a vez já concluída' : `as ${vezes} vezes já concluídas`}` : ''}${juntas ? ` e ${juntas === 1 ? 'a anotação juntada' : `as ${juntas} anotações juntadas`}` : ''}. Não tem volta.${nuvem.situacao === 'parado' ? '' : ' Sai também do Drive e das cópias.'} Arquivos que você já exportou continuam com ele.`, 'Apagar')) return;
    if (await gravar(() => banco.apagar(id))) { avisar('Apagado'); ir(origem); }
  };
  const colunas = aberto && el('section', { class: 'bloco', style: 'padding-bottom:0' }, el('h2', { style: 'font-size:16px' }, 'Andamento'), el('div', { class: 'opcoes', role: 'group', 'aria-label': 'Andamento' }, Object.entries(ANDAMENTO).map(([k, t]) => bt(k === 'esperando' ? 'Esperando' : t, '', async () => { if (andamento(x) !== k && await gravar(() => banco.alterar(id, (a) => ({ andamento: k, fixos: fixar(a, ['andamento']) }), comResumo))) desenhar(); }, { 'aria-pressed': String(andamento(x) === k) }))));
  const etapas = aberto && (x.tipo === 'projeto' || x.etapas?.length ? secaoEtapas(id, refazerVersoes) : el('section', { class: 'bloco' }, bt('Dividir em etapas', '', (e) => { const n = secaoEtapas(id, refazerVersoes); e.currentTarget.parentElement.replaceWith(n); n.querySelector('input').focus(); })));
  return el('div', { style: 'display:contents' }, topo(x.titulo, `${x.tipo ? TIPOS[x.tipo] : 'Registro'}, ${aberto ? ANDAMENTO[andamento(x)].toLowerCase() : ESTADO[x.estado]}`, origem),
    bate,
    q && el('section', { class: 'bloco', style: 'padding-top:4px' }, el('h2', {}, q.texto), q.caixa),
    el('dl', { style: 'margin:6px 20px 0' }, linha('Quando', quandoTexto(x, true)), !x.hora || x.duracao_min ? null : linha('Duração', 'A definir'), linha('Prioridade', x.prioridade ? PRIORIDADES[x.prioridade] : 'Não definida'), linha('Categoria', x.categoria ? `${x.categoria}${daIA(x, 'categoria') ? ', pela IA' : ''}` : x.ia === 'fila' && nuvem.ate && iaLigada() ? (iaLendo() ? 'A IA está lendo' : 'A IA vai sugerir') : 'Aguardando categoria'), linha('Está com', QUEM[x.responsavel]), x.tipo === 'compromisso' && linha('Agenda', x.agenda ? AGENDAS[x.agenda] : 'Não enviado'), linha('Repete', repeteTexto(x.recorrencia)), preso && linha('Depende de', el('a', { href: `#/item/${preso.id}` }, preso.titulo)), x.valor !== null && x.valor !== undefined && linha('Valor', dinheiro(x.valor))),
    el('section', { class: 'bloco', style: 'padding-top:16px;padding-bottom:0' }, el('h2', { style: 'font-size:16px;margin-bottom:4px' }, 'Por que está assim'), el('p', { style: 'color:var(--apoio)' }, [...(x.fixos?.length ? ['Você ajustou este item à mão.'] : x.motivos || []), x.frase && `Seu registro: "${x.frase}"`].filter(Boolean).join(' '))),
    el('div', { class: 'lado', style: 'padding:18px 20px 8px' }, aberto ? [bt('Concluir', 'ambar', concluir, { style: 'min-height:50px' }), linkBt('Editar', '', `#/editar/${id}`)] : bt(x.estado === 'concluido' ? 'Reabrir' : 'Recuperar', 'ambar', () => estado({ estado: 'aberto', concluido_em: null, junto_de: null }, x.estado === 'concluido' ? 'Reaberto' : 'Recuperado', 'Voltou para a lista'), { style: 'min-height:50px' })),
    secaoNotas(x), colunas, etapas,
    el('section', { class: 'painel', style: 'margin-top:10px' }, el('h2', {}, 'Versões'), versoes,
      el('div', { class: 'pilha' }, x.estado !== 'excluido' && [bt('Excluir', 'largo', () => estado({ estado: 'excluido', junto_de: null }, 'Excluído', 'Excluído', true)), el('p', { class: 'apoio' }, 'Sai das telas e fica no histórico.')], bt('Apagar definitivamente', 'vazado largo', apagar), el('p', { class: 'apoio' }, 'Remove o item, as versões e as cópias. Não tem volta.'))));
}

const dataNota = (n) => dataCurta(hoje(n.criado_em));
const anotacoes = (n) => (n === 1 ? '1 anotação' : `${n} anotações`);
// Cada linha abre e mostra a anotação de onde saiu, com as suas palavras.
function verOrganizacao(o, notas) {
  const m = new Map(notas.map((n) => [n.id, n]));
  const linha = (l, classe = '') => el('details', { class: `origem ${classe}` }, el('summary', {}, l.texto), l.notas.map((id) => m.get(id)).filter(Boolean).map((n) => el('p', {}, `${dataNota(n)}: "${textoNota(n)}"`)));
  return el('div', { class: 'organizada' }, o.resumo && el('p', { class: 'resumo' }, o.resumo), o.grupos.map((g) => [el('h3', {}, g.titulo), g.linhas.map((l) => linha(l))]), o.duvidas.length > 0 && [el('h3', {}, 'Para você decidir'), o.duvidas.map((l) => linha(l, 'decidir'))]);
}
function secaoNotas(x) {
  const ideia = x.tipo === 'ideia' || x.tipo === 'projeto';
  if (!ideia && !x.juntas) return null;
  const notas = notasDe(x.id, todos), org = organizacaoDe(x.id, todos), aberto = x.estado === 'aberto', mudou = org && (org.novas || org.sairam);
  const separar = async (n) => { if (await gravar(() => banco.separarNotas([{ id: n.id, estado: 'aberto', junto_de: null }]))) { avisar('Voltou a ser um item separado', 'Desfazer', async () => { if (await gravar(() => banco.juntarNotas([n.id], x.id))) desenhar(); }); desenhar(); } };
  const tirar = async () => { const ids = todos.filter((i) => i.organiza === x.id).map((i) => i.id); if (await gravar(() => banco.alterarVarios(ids, () => ({ organiza: null }), 'Organização tirada'))) { avisar('Organização tirada. As anotações continuam', 'Desfazer', async () => { if (await gravar(() => banco.alterarVarios(ids, () => ({ organiza: x.id }), 'Organização de volta'))) desenhar(); }); desenhar(); } };
  return [org && el('section', { class: 'bloco' }, el('h2', {}, 'Organizado'), el('p', { class: 'apoio', style: 'font-size:15px' }, mudou ? [org.novas && `${anotacoes(org.novas)} ${org.novas === 1 ? 'nova' : 'novas'} fora daqui`, org.sairam && `${anotacoes(org.sairam)} ${org.sairam === 1 ? 'saiu' : 'saíram'}`].filter(Boolean).join(', ').concat('. Organize de novo para atualizar.') : 'Toque em uma linha para ver a anotação original.'), verOrganizacao(org, notas), aberto && bt('Tirar a organização', '', tirar, { style: 'margin-top:12px' })),
    el('section', { class: 'bloco' }, el('h2', {}, anotacoes(notas.length)), notas.length > 1 && notas.map((n) => el('div', { class: 'item' }, duasLinhas(textoNota(n), dataNota(n)), aberto && n.id !== x.id && bt('Separar', '', () => separar(n), { 'aria-label': `Separar: ${textoNota(n)}` }))),
      aberto && el('div', { class: 'lado', style: 'padding-top:14px' }, notas.length > 1 && linkBt(org ? 'Organizar de novo' : 'Organizar', mudou || !org ? 'ambar' : '', `#/organizar/${x.id}`), linkBt('Juntar outras', '', `#/juntar/${x.id}`)))];
}
// Escolher à mão o que entra nesta ideia. Primeiro as ideias e projetos, depois as tarefas sem dia.
function telaJuntar(id) {
  const x = itens.find((i) => i.id === id && i.estado === 'aberto');
  if (!x) return telaInicio();
  const primeiro = new Set(ideias(itens, id).map((i) => i.id)), l = itens.filter((i) => i.id !== id && podeEntrar(i)).sort((a, b) => primeiro.has(b.id) - primeiro.has(a.id) || b.criado_em - a.criado_em).slice(0, 100), sim = new Set();
  const ok = bt('Escolha as anotações', 'ambar largo', async () => { if (await juntar1([...sim], x)) ir(`#/item/${id}`); }, { disabled: true });
  return el('div', { style: 'display:contents' }, topo('Juntar outras', `Entram em "${x.titulo}"`, `#/item/${id}`), el('section', { class: 'bloco', style: 'padding-bottom:20px' }, l.length ? l.map((i) => el('div', { class: 'etapa' }, el('button', { type: 'button', class: 'marca', role: 'checkbox', 'aria-checked': 'false', onclick: (e) => {
    const b = e.currentTarget;
    if (!sim.delete(i.id)) sim.add(i.id);
    b.setAttribute('aria-checked', String(sim.has(i.id)));
    b.firstChild.replaceChildren(...(sim.has(i.id) ? [icone('M4 10.5l4 4 8-9')] : []));
    ok.disabled = !sim.size; ok.textContent = sim.size ? `Juntar ${anotacoes(sim.size)}` : 'Escolha as anotações';
  } }, el('i', { 'aria-hidden': 'true' }), el('span', {}, i.titulo, el('small', { class: 'apoio', style: 'display:block' }, i.tipo ? TIPOS[i.tipo] : 'Registro'))))) : el('p', { class: 'apoio' }, 'Nada para juntar. Aparecem aqui ideias, projetos e tarefas sem dia marcado.')), l.length > 0 && el('div', { class: 'fixo' }, ok));
}
// Mostra a proposta antes de valer. A mesma proposta fica guardada enquanto as anotações não mudam.
let proposta = null;
function telaOrganizar(id) {
  const x = itens.find((i) => i.id === id && i.estado === 'aberto'), notas = x ? notasDe(id, todos) : [];
  if (notas.length < 2) return telaInicio();
  const caixa = el('section', { class: 'bloco', style: 'padding-bottom:30px', 'aria-live': 'polite' }), lista = notas.map((n) => ({ id: n.id, texto: textoNota(n) })), chave = JSON.stringify([x.titulo, lista]);
  const dizer = (t, b) => caixa.replaceChildren(el('p', { style: 'margin:8px 0 14px' }, t), ...(b ? [b] : []));
  const mostrar = (p) => {
    let trocar = false;
    caixa.replaceChildren(...[el('p', { class: 'apoio', style: 'font-size:15px' }, 'Toque em uma linha para ver a anotação original. Nada foi trocado ainda.'), verOrganizacao(p.organizado, notas),
      p.titulo && el('div', { class: 'etapa', style: 'margin-top:14px' }, el('button', { type: 'button', class: 'marca', role: 'checkbox', 'aria-checked': 'false', onclick: (e) => { trocar = !trocar; e.currentTarget.setAttribute('aria-checked', String(trocar)); e.currentTarget.firstChild.replaceChildren(...(trocar ? [icone('M4 10.5l4 4 8-9')] : [])); } }, el('i', { 'aria-hidden': 'true' }), el('span', {}, `Trocar o nome para "${p.titulo}"`))),
      el('div', { class: 'lado', style: 'padding-top:18px' }, bt('Usar assim', 'ambar', async () => {
        const g = await gravar(() => banco.guardarOrganizacao(id, p.organizado, trocar ? p.titulo : null));
        if (!g) return;
        proposta = null;
        avisar('Organizado. As anotações originais continuam', 'Desfazer', async () => { if (await gravar(() => banco.alterar(g.organizacao, () => ({ organiza: null }), 'Organização desfeita')) && (!g.titulo || await gravar(() => banco.alterar(id, () => ({ titulo: g.titulo, fixos: g.fixos }), 'Nome de volta')))) desenhar(); });
        ir(`#/item/${id}`);
      }), bt('Não usar', '', () => { ir(`#/item/${id}`); }))].filter(Boolean));
  };
  const pedir = async () => {
    if (proposta?.chave === chave) { mostrar(proposta.p); return; }
    if (!iaLigada()) { dizer('A IA está desligada.', linkBt('Abrir Ajustes', '', '#/ajustes')); return; }
    if (!nuvem.ate) { dizer('A IA começa a funcionar depois que você conectar ao Google.', linkBt('Abrir Ajustes', '', '#/ajustes')); return; }
    if (!cabe(lista.map((n) => n.texto))) { dizer(`É muita coisa de uma vez. Cabem até ${MAX_NOTAS} anotações, ou umas 6 páginas de texto. Separe uma parte e tente de novo.`); return; }
    dizer(`Lendo ${anotacoes(lista.length)}. Leva alguns segundos.`);
    try { const p = await organizar(x.titulo, lista); proposta = { chave, p }; mostrar(p); } catch (e) {
      dizer(e.tipo === 'cota' ? `A cota grátis acabou. Volta ${hoje(nuvem.ia.volta) === hoje() ? '' : 'amanhã '}às ${agora(nuvem.ia.volta)}.` : e.tipo === 'offline' ? 'Sem internet. Tente de novo quando ela voltar.' : e.tipo === 'entrar' ? 'Entre no Google de novo, em Ajustes.' : `${e.message.replace(/\.$/, '')}. Suas anotações continuam iguais.`, bt('Tentar de novo', '', pedir));
    }
  };
  pedir();
  return el('div', { style: 'display:contents' }, topo('Organizar', x.titulo, `#/item/${id}`), caixa);
}

function telaEditar(id) {
  const x = itens.find((i) => i.id === id);
  if (!x) return telaInicio();
  const campo = (nome, rotulo, n) => { n.id = `c-${nome}`; n.name = nome; return [el('label', { for: n.id }, rotulo), n]; };
  const texto = (nome, rotulo, v, a = {}) => { const n = el('input', { type: 'text', ...a }); n.value = v ?? ''; return campo(nome, rotulo, n); };
  const escolha = (nome, rotulo, v, l, vazio) => { const n = el('select', {}, vazio && el('option', { value: '' }, vazio), Object.entries(l).map(([k, t]) => el('option', { value: k }, t))); n.value = v ?? ''; return campo(nome, rotulo, n); };
  const dias = new Set(x.recorrencia?.dias || []);
  const caixaDias = el('div', { class: 'opcoes dias', role: 'group', 'aria-label': 'Dias da semana' }, SEMANA.map((s, i) => bt(s.slice(0, 3), '', (e) => { if (!dias.delete(i)) dias.add(i); e.currentTarget.setAttribute('aria-pressed', dias.has(i)); }, { 'aria-pressed': String(dias.has(i)) })));
  const rep = escolha('recorrencia', 'Repete', x.recorrencia?.tipo, REPETE, 'Não repete');
  const ver = () => { caixaDias.hidden = rep[1].value !== 'semanal'; caixaDias.style.display = caixaDias.hidden ? 'none' : ''; };
  rep[1].onchange = ver; ver();
  const outros = podeDepender(x, itens), preso = trava(x, itens);
  const dep = outros.length ? escolha('depende_de', 'Depende de', preso?.id, Object.fromEntries(outros.map((i) => [i.id, i.titulo])), 'Nada') : [];
  const agendaCampo = escolha('agenda', 'Agenda do Google, para compromisso', x.agenda, AGENDAS, 'Decidir ao salvar');
  const cats = [...new Set(itens.map((i) => i.categoria).filter(Boolean))].sort();
  const form = el('form', { class: 'bloco', style: 'padding-top:0;padding-bottom:calc(env(safe-area-inset-bottom) + 30px)', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form)), limpo = (s) => s.trim().replace(/\s+/g, ' ');
    const dur = v.duracao_min ? Number(v.duracao_min) : null, valor = v.valor ? Number(v.valor.replace(/[R$\s]/gi, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) : null;
    if (!limpo(v.titulo)) return avisar('Escreva um título.');
    if (dur !== null && !(Number.isInteger(dur) && dur >= 1 && dur <= 1440)) return avisar('A duração vai de 1 a 1440 minutos.');
    if (valor !== null && !(valor >= 0)) return avisar('Confira o valor. Exemplo: 1.250,00');
    const categoria = cats.find((c) => c.localeCompare(limpo(v.categoria), 'pt-BR', { sensitivity: 'base' }) === 0) || limpo(v.categoria) || null;
    const m = { titulo: limpo(v.titulo), tipo: v.tipo || null, data: v.data || null, hora: v.hora || null, duracao_min: dur, prioridade: v.prioridade || null, categoria, responsavel: v.responsavel, valor, agenda: v.agenda || (v.tipo === 'compromisso' ? agendaDe(`${limpo(v.titulo)} ${x.tipo === 'compromisso' ? '' : x.frase || ''}`) : null), ...('depende_de' in v ? { depende_de: v.depende_de || null } : {}), ...(v.responsavel !== x.responsavel ? { andamento: null } : {}) };
    const ok = await gravar(() => banco.alterar(id, (a) => {
      let r = null;
      if (v.recorrencia) {
        r = { tipo: v.recorrencia };
        if (r.tipo === 'semanal') r.dias = [...dias].sort();
        if (r.tipo === 'mensal' && m.data) r.dia = a.data === m.data && a.recorrencia?.dia ? a.recorrencia.dia : Number(m.data.slice(8));
      }
      const b = { ...m, recorrencia: r, prazo: !!(a.prazo && m.data) };
      const mudou = Object.keys(b).filter((k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null));
      // Só vale o que você mexeu na tela: o resto pode ter chegado do Drive nesse meio tempo.
      for (const k of Object.keys(b)) if (igual(b[k], x[k])) b[k] = a[k] ?? null;
      const falta = faltaDepois(b, a);
      if (b.tipo === 'compromisso' && !b.agenda && !falta.includes('agenda')) falta.push('agenda');
      return { ...b, falta, fixos: fixar(a, mudou) };
    }, comResumo));
    // O que a IA viu e você mudou vira material para o aprendizado de domingo.
    const frase = x.frase || x.titulo, correcoes = ok && x.ia === 'feita' ? ['categoria', 'tipo'].filter((k) => !igual(ok[k], x[k]) && (k === 'categoria' || ok[k] !== 'compromisso')).map((campo) => ({ id, frase, campo, de: x[campo] || null, para: ok[campo] || null, em: Date.now() })) : [];
    if (correcoes.length) await configurar('correcoes', (c = []) => [...c.filter((a) => !(a.id === id && correcoes.some((b) => b.campo === a.campo))), ...correcoes].slice(-50));
    if (ok) { avisar('Alterações salvas'); ir(`#/item/${id}`); }
    return undefined;
  } },
  texto('titulo', 'Título', x.titulo, { maxlength: 200 }), escolha('tipo', 'Tipo', x.tipo, TIPOS, 'Não definido'),
  el('div', { class: 'lado' }, el('div', { style: 'min-width:0' }, texto('data', 'Dia', x.data, { type: 'date' })), el('div', { style: 'min-width:0' }, texto('hora', 'Horário', x.hora, { type: 'time' }))),
  el('div', { class: 'lado' }, el('div', { style: 'min-width:0' }, texto('duracao_min', 'Duração em minutos', x.duracao_min, { inputmode: 'numeric' })), el('div', { style: 'min-width:0' }, escolha('prioridade', 'Prioridade', x.prioridade, PRIORIDADES, 'Não definida'))),
  texto('categoria', 'Categoria', x.categoria, { maxlength: 40, list: 'cats', autocomplete: 'off' }), el('datalist', { id: 'cats' }, cats.map((c) => el('option', { value: c }))),
  escolha('responsavel', 'Está com', x.responsavel, QUEM), dep, agendaCampo, rep, caixaDias,
  texto('valor', 'Valor em reais, se tiver', x.valor !== null && x.valor !== undefined ? x.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '', { inputmode: 'decimal' }),
  el('button', { class: 'bt ambar largo', style: 'margin-top:24px' }, 'Salvar alterações'));
  return el('div', { style: 'display:contents' }, topo('Editar', null, `#/item/${id}`), form);
}

function telaConflito(a, b) {
  const par = conflitos(comAgenda()).find((p) => p[0].id === a && p[1].id === b);
  if (!par) return el('div', { style: 'display:contents' }, topo('Conflito resolvido'), el('p', { class: 'bloco apoio', style: 'font-size:16px' }, 'Esses dois horários não batem mais.'));
  const [meu, outro] = par[0].externo ? [par[1], par[0]] : par;
  const manter = async () => { if (await gravar(() => banco.alterar(meu.id, (x) => ({ aceitos: [...(x.aceitos || []), chaveConflito(...par)] }), outro.externo ? 'Mantido junto com um evento da agenda' : `Mantido junto com ${outro.titulo}`))) { avisar('Certo, os dois ficam. Se um horário mudar, eu aviso de novo.'); ir('#/'); } };
  return el('div', { style: 'display:contents' }, topo('Dois compromissos no mesmo horário', dataLonga(par[1].data)),
    el('section', { class: 'bloco' }, par.map((x) => el('div', { class: 'item' }, duasLinhas(x.titulo, quandoTexto(x)), x.externo ? el('span', { class: 'apoio' }, x.externo === 'family' ? 'No Family' : 'Na agenda') : linkBt('Mudar', '', `#/editar/${x.id}`)))),
    el('section', { class: 'bloco' }, bt('Manter os dois', 'ambar largo', manter), el('p', { class: 'apoio', style: 'margin-top:10px' }, 'O app nunca muda um horário sozinho.')));
}

const ultimaCopia = { ler() { try { return Number(localStorage.getItem('niloflow-ultima-copia')) || 0; } catch { return 0; } }, gravar(t) { try { localStorage.setItem('niloflow-ultima-copia', String(t)); } catch {} } };

const AVISOS = { ligado: 'Conectado ao Google', cancelado: 'Você não concluiu a entrada no Google.', expirou: 'A entrada demorou demais. Tente de novo.', permissao: 'Faltou marcar todas as permissões na tela do Google.', 'outra-conta': 'Essa conta do Google não é a dona deste Niloflow.', google: 'O Google recusou a entrada. Tente de novo.' };

// Google, cópias e conferências. Refeita sozinha quando a situação muda.
function secaoNuvem() {
  if (!disponivel) return el('section', { class: 'bloco' }, el('h2', {}, 'Endereço novo'), el('p', { style: 'margin:6px 0 12px;color:var(--apoio);font-size:15px' }, 'O Niloflow mudou de endereço para salvar no Drive. Exporte o arquivo aqui embaixo, abra o endereço novo no Safari, adicione à Tela de Início e importe o arquivo lá.'), linkBt('Abrir o endereço novo', 'ambar largo', NOVO_ENDERECO));
  const s = nuvem.situacao, fora = s === 'parado' || s === 'entrar', n = esperando();
  const texto = { parado: ['Não conectado', 'Seus registros ficam só neste iPhone'], entrar: ['A entrada venceu', 'Entre de novo para voltar a enviar'], ok: ['Conectado', n ? (n === 1 ? '1 registro para enviar' : `${n} registros para enviar`) : `Tudo no Drive desde ${minuscula(momento(nuvem.ate))}`], enviando: ['Conectado', 'Conferindo com o Drive'], offline: ['Sem internet', n ? (n === 1 ? '1 registro esperando' : `${n} registros esperando`) : 'Tudo já está no Drive'], erro: ['O Drive não respondeu', `${nuvem.erro}. Tento de novo sozinho`] }[s];
  const desligar = async () => {
    if (!await confirmar('Desconectar o Google?', 'O envio ao Drive, as cópias diárias e a agenda param. O que já está no Google e neste iPhone continua lá.', 'Desconectar')) return;
    try { await sair(); avisar('Google desconectado'); } catch { avisar('Não consegui desconectar. Tente de novo com internet.'); }
  };
  const ultima = (o) => nuvem.revisoes.find((r) => r.origem === o), conf = (titulo, o) => { const r = ultima(o); return r && el('div', { class: 'item' }, duasLinhas(titulo, `${momento(Date.parse(r.inicio))}, ${r.ok ? `tudo certo${r.tratados ? `, ${r.tratados} pela IA` : ''}` : `falhou: ${r.erro}`}`)); };
  return el('div', {},
    el('section', { class: 'bloco' }, el('h2', {}, 'Google'), el('div', { class: 'item' }, duasLinhas(...texto), fora ? linkBt('Entrar', 'ambar', '/google/entrar') : bt('Enviar agora', '', () => sincronizar(), { disabled: s === 'enviando' })),
      !fora && el('div', { class: 'item' }, duasLinhas('Agenda pessoal e Family', nuvem.agendaErro ? `Não conferi: ${nuvem.agendaErro}. Tento de novo sozinho` : nuvem.agendaAte ? `Conferida ${minuscula(momento(nuvem.agendaAte))}` : 'Ainda não conferida')),
      !fora && el('div', { class: 'item' }, duasLinhas('Pasta Niloflow', 'O arquivo não tem senha própria: vale a da sua conta'), bt('Desconectar', '', desligar))),
    !fora && secaoIA(),
    !fora && el('section', { class: 'bloco' }, el('h2', {}, 'Cópias de segurança'), el('div', { class: 'item' }, duasLinhas(nuvem.copias.length === 1 ? '1 cópia no Drive' : `${nuvem.copias.length} cópias no Drive`, nuvem.copia && !nuvem.copia.ok ? `A última tentativa falhou: ${nuvem.copia.erro}` : nuvem.copias.length ? `A mais nova é de ${minuscula(dataCurta(nuvem.copias[0].dia))}. Uma por dia, às 23:55` : 'A primeira sai depois do próximo envio'), nuvem.copias.length > 0 && linkBt('Restaurar', '', '#/copias'))),
    !fora && nuvem.revisoes.length > 0 && el('section', { class: 'bloco' }, el('h2', {}, 'Conferências com o app fechado'), conf('Todo dia às 23:55', '23:55'), conf('A cada 3 horas', 'a cada 3 h')));
}

function secaoIA() {
  const fila = itens.filter((x) => x.estado === 'aberto' && x.ia === 'fila').length, ligada = iaLigada(), espera = nuvem.ia.volta > Date.now();
  const texto = !ligada ? 'Nenhum texto é enviado' : !nuvem.ate ? 'Começa depois que você conectar ao Google' : espera && nuvem.ia.erro === 'cota' ? `A cota grátis acabou. Volta ${hoje(nuvem.ia.volta) === hoje() ? '' : 'amanhã '}às ${agora(nuvem.ia.volta)}${fila ? `, ${fila} na fila` : ''}` : espera ? `${nuvem.ia.erro}. Tento de novo em alguns minutos` : fila ? `${fila} ${fila === 1 ? 'registro' : 'registros'} na fila` : 'Tudo conferido';
  const nomes = conf('pessoas', []).length, regras = conf('regras', []).length, novas = conf('propostas', []).length;
  return el('section', { class: 'bloco' }, el('h2', {}, 'IA'),
    el('div', { class: 'item' }, duasLinhas(ligada ? 'Gemma, ligada' : 'Desligada', texto), bt(ligada ? 'Desligar' : 'Ligar', '', async () => { await configurar('ia', () => !ligada); avisar(ligada ? 'IA desligada' : 'IA ligada'); desenhar(); })),
    el('div', { class: 'item' }, duasLinhas(nomes ? `${nomes} ${nomes === 1 ? 'nome escondido' : 'nomes escondidos'}` : 'Nomes escondidos: nenhum', 'A IA recebe "Pessoa 1" no lugar deles'), linkBt('Editar', '', '#/nomes')),
    el('div', { class: 'item' }, duasLinhas(regras === 1 ? '1 regra aprovada' : `${regras} regras aprovadas`, novas ? (novas === 1 ? '1 esperando você' : `${novas} esperando você`) : 'Aprendizado todo domingo às 23:55'), linkBt('Ver regras', '', '#/regras')));
}
function telaNomes() {
  const campo = el('textarea', { id: 'nomes', rows: 8, maxlength: 3000, autocapitalize: 'words' });
  campo.value = conf('pessoas', []).join('\n');
  return el('div', { style: 'display:contents' }, topo('Nomes escondidos', 'Ficam só no iPhone e no seu Drive', '#/ajustes'), el('section', { class: 'bloco' }, el('label', { for: 'nomes', style: 'margin-top:0' }, 'Um nome por linha'), campo, el('p', { class: 'apoio', style: 'margin:10px 0 16px;font-size:15px' }, 'Coloque também apelidos. O app já esconde sozinho palavras com letra maiúscula no meio da frase, mas a lista pega os nomes ditados em minúscula.'),
    bt('Salvar nomes', 'ambar largo', async () => { const l = [...new Set(campo.value.split('\n').map((t) => t.trim().replace(/\s+/g, ' ').slice(0, 100)).filter(Boolean))].slice(0, 100); await configurar('pessoas', () => l); avisar(l.length === 1 ? '1 nome salvo' : `${l.length} nomes salvos`); ir('#/ajustes'); })));
}
function telaRegras() {
  const regras = conf('regras', []), propostas = conf('propostas', []);
  const tirar = (p) => configurar('propostas', (l = []) => l.filter((x) => textoRegra(x) !== textoRegra(p)));
  const responder1 = async (p, sim) => { await configurar(sim ? 'regras' : 'negadas', (l = []) => [...l.filter((t) => t !== textoRegra(p)), textoRegra(p)].slice(-60)); await tirar(p); avisar(sim ? 'Regra aprovada' : 'Certo, não vale'); desenhar(); };
  return el('div', { style: 'display:contents' }, topo('Regras da IA', 'Só valem as que você aprovou', '#/ajustes'),
    propostas.length > 0 && el('section', { class: 'bloco' }, el('h2', {}, 'Para aprovar'), propostas.map((p) => el('div', { class: 'questao', style: 'margin-top:10px' }, el('div', { class: 'forte' }, textoRegra(p)), el('div', { class: 'lado', style: 'margin-top:10px' }, bt('Aprovar', 'ambar', () => responder1(p, true)), bt('Não vale', '', () => responder1(p, false)))))),
    el('section', { class: 'bloco' }, el('h2', {}, 'Aprovadas'), regras.length ? regras.map((t) => el('div', { class: 'item' }, duasLinhas(t), bt('Tirar', '', async () => { await configurar('regras', (l = []) => l.filter((x) => x !== t)); avisar('Regra tirada'); desenhar(); }))) : el('p', { class: 'apoio', style: 'margin-top:6px;font-size:15px' }, 'Nenhuma ainda. No domingo à noite, a IA olha o que você corrigiu na semana e propõe até 3.')));
}
function telaAssunto(nome = '') {
  let t = ''; try { t = decodeURIComponent(nome); } catch { /* endereço estragado */ }
  const s = novasCategorias().find((x) => x.nome === t);
  return el('div', { style: 'display:contents' }, topo(s ? s.nome : 'Sugestão', s ? `${s.itens.length} itens sem categoria` : null, '#/quadro'), s ? [el('section', { class: 'bloco' }, s.itens.map((x) => linhaItem(x))), el('div', { class: 'lado', style: 'padding:14px 20px' }, bt('Aprovar', 'ambar', async () => { await aprovarCategoria(s); ir('#/quadro'); }), bt('Não criar', '', async () => { await recusarCategoria(s); ir('#/quadro'); }))] : el('p', { class: 'bloco apoio' }, 'Esta sugestão já foi respondida.'));
}

function telaZerar() {
  const google = nuvem.ate > 0, n = todos.filter((x) => !x.organizado).length;
  const campo = el('input', { id: 'certeza', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', oninput: () => { ok.disabled = campo.value.trim().toUpperCase() !== 'APAGAR'; } });
  const ok = bt('Apagar tudo', 'vazado largo', async () => {
    if (!await confirmar('Apagar tudo mesmo?', `${n === 1 ? '1 registro some' : `${n} registros somem`} para sempre.${google ? ' Deixe o app aberto até terminar.' : ''}`, 'Apagar tudo', 'vazado')) return;
    ok.disabled = true; ok.textContent = 'Apagando...';
    try {
      const r = await zerar();
      await reler();
      rascunho.gravar(''); proposta = null;
      avisar(r.completo ? 'Tudo apagado. Pode começar' : 'Apaguei do iPhone. O Google termina sozinho quando a internet voltar');
      ir('#/');
    } catch (e) { avisar(e.message || 'Não consegui apagar.'); ok.disabled = false; ok.textContent = 'Apagar tudo'; }
  }, { disabled: true, style: 'margin-top:14px' });
  const lista = (t, l) => [el('h2', { style: 'margin-top:18px' }, t), el('ul', { class: 'partes' }, l.map((i) => el('li', {}, i)))];
  return el('div', { style: 'display:contents' }, topo('Começar do zero', 'Não tem volta', '#/ajustes'), el('section', { class: 'bloco', style: 'padding-bottom:40px' },
    lista('Some', [`${n === 1 ? '1 registro' : `Todos os ${n} registros`}, com versões, excluídos e histórico`, google && 'Os arquivos e as cópias diárias no Drive', google && 'Os eventos que o Niloflow criou na agenda pessoal e no Family', 'Nomes escondidos, regras e correções da IA'].filter(Boolean)),
    lista('Fica', [google && 'Todos os outros eventos da sua agenda', google ? 'A ligação com o Google' : 'O app instalado', 'Arquivos de cópia que você exportou. Eles não trazem de volta o que for apagado aqui'].filter(Boolean)),
    el('label', { for: 'certeza', style: 'margin-top:22px' }, 'Para liberar, escreva APAGAR'), campo, ok));
}

async function telaCopias() {
  const base = topo('Cópias de segurança', 'Uma por dia, das últimas 7', '#/ajustes');
  let l;
  try { l = await listarCopias(); } catch { return el('div', { style: 'display:contents' }, base, el('p', { class: 'bloco apoio', style: 'font-size:16px' }, 'Para ver as cópias, é preciso internet e estar conectado ao Google.')); }
  const restaurar = async (c, botao) => {
    botao.disabled = true;
    try {
      const copia = await lerCopia(c.id), [, m, d] = c.dia.split('-'), nome = `${d}/${m}`, r = voltar(await banco.tudo(), copia, nome);
      const n = (q, um, varios) => q && `${q} ${q === 1 ? um : varios}`;
      if (!r.gravar.length) { avisar('Nada para voltar. Está tudo como nessa cópia.'); return; }
      const partes = [n(r.voltam, 'item volta a como estava', 'itens voltam a como estavam'), n(r.novos, 'item volta a existir', 'itens voltam a existir'), n(r.ficam, 'criado depois continua', 'criados depois continuam'), n(r.barrados, 'que você apagou não volta', 'que você apagou não voltam')].filter(Boolean);
      if (!await confirmar(`Voltar para a cópia de ${nome}?`, `${partes.join(', ')}. Como está agora fica guardado nas versões de cada item.`, 'Restaurar', 'ambar')) return;
      if (await gravar(() => banco.fundir((aqui) => voltar(aqui, copia, nome)))) { avisar('Cópia restaurada'); ir('#/'); }
    } catch (e) { avisar(e.tipo === 'offline' ? 'Sem internet. Tente de novo depois.' : e.message); } finally { botao.disabled = false; }
  };
  return el('div', { style: 'display:contents' }, base, el('section', { class: 'bloco' }, l.length ? l.map((c) => el('div', { class: 'item' }, duasLinhas(dataLonga(c.dia)), bt('Restaurar', '', (e) => restaurar(c, e.currentTarget), { 'aria-label': `Restaurar a cópia de ${dataLonga(c.dia)}` }))) : el('p', { class: 'apoio' }, 'Ainda não há cópias.')));
}

// O arquivo fica pronto ao abrir os Ajustes, porque o iPhone só abre o compartilhar logo depois do toque.
async function telaAjustes(aviso) {
  if (AVISOS[aviso]) { avisar(AVISOS[aviso]); history.replaceState(null, '', '#/ajustes'); }
  situacao();
  const exc = doGrupo(itens, 'excluidos', hoje()).length, quando = ultimaCopia.ler();
  const arquivo = new File([montar(await banco.tudo())], `niloflow-${hoje()}.json`, { type: 'application/json' });
  const exportar = async () => {
    if (navigator.canShare?.({ files: [arquivo] })) {
      try { await navigator.share({ files: [arquivo] }); } catch (e) { if (e.name !== 'AbortError') avisar('Não consegui abrir o compartilhar. Tente de novo.'); return; }
    } else {
      const a = el('a', { href: URL.createObjectURL(arquivo), download: arquivo.name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
    ultimaCopia.gravar(Date.now());
    avisar('Cópia exportada');
    desenhar();
  };
  const campo = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Arquivo da cópia', onchange: async () => {
    const f = campo.files[0];
    campo.value = '';
    if (!f) return;
    let copia, r;
    try {
      if (f.size > LIMITE) throw new Error('Arquivo grande demais para ser uma cópia do Niloflow.');
      copia = ler(await f.text());
      r = juntar(await banco.tudo(), copia);
    } catch (e) { avisar(e.message || 'Não consegui ler o arquivo.'); return; }
    const n = (q, um, varios) => q && `${q} ${q === 1 ? um : varios}`;
    const barrados = n(r.barrados, 'que você apagou não volta', 'que você apagou não voltam');
    if (!r.gravar.length) { avisar(`Nada para importar. ${barrados ? `${barrados}.` : 'Está tudo igual.'}`); return; }
    const partes = [n(r.novos, 'item novo', 'itens novos'), n(r.atualizados, 'item mais recente na cópia', 'itens mais recentes na cópia'), n(r.guardados, 'item em que vale o do iPhone', 'itens em que vale o do iPhone'), n(r.iguais, 'igual', 'iguais'), barrados].filter(Boolean);
    if (!await confirmar('Importar esta cópia?', `Feita ${minuscula(momento(copia.exportado_em))}. ${partes.join(', ')}. ${r.atualizados || r.guardados ? 'A outra versão fica guardada no item. ' : ''}Nada do que está aqui é apagado.`, 'Importar', 'ambar')) return;
    if (await gravar(() => banco.fundir((aqui) => juntar(aqui, copia)))) { avisar('Cópia importada'); desenhar(); }
  } });
  return el('div', { style: 'display:contents' }, topo('Ajustes'), el('div', { class: 'secao-nuvem' }, secaoNuvem()),
    el('section', { class: 'bloco' }, el('h2', {}, 'Seus dados'), el('div', { class: 'item onde' }, duasLinhas(`${itens.length} ${itens.length === 1 ? 'item guardado' : 'itens guardados'}`, ondeEstao())), el('div', { class: 'item' }, duasLinhas(`${exc} ${exc === 1 ? 'item excluído' : 'itens excluídos'}`, 'Dá para recuperar'), exc > 0 && linkBt('Ver', '', '#/lista/excluidos')),
      disponivel && el('div', { class: 'item' }, duasLinhas('Começar do zero', nuvem.zerando ? 'Falta terminar de apagar no Google. Continua sozinho' : 'Apaga todos os registros. Não tem volta'), !nuvem.zerando && linkBt('Abrir', '', '#/zerar'))),
    el('section', { class: 'bloco' }, el('h2', {}, 'Cópia em arquivo'), el('div', { class: 'item' }, duasLinhas(quando ? `Última cópia: ${minuscula(momento(quando))}` : 'Nenhuma cópia ainda', 'O arquivo não tem senha. Guarde em um lugar só seu')),
      el('div', { class: 'lado', style: 'padding-top:14px' }, bt('Exportar arquivo', '', exportar, { style: 'min-height:48px' }), bt('Importar arquivo', '', () => campo.click(), { style: 'min-height:48px' })), campo),
    el('section', { class: 'bloco' }, el('h2', {}, 'App'), el('div', { class: 'item' }, duasLinhas(`Versão ${VERSAO}`, navigator.serviceWorker?.controller ? 'Pronto para usar sem internet' : 'Preparando o uso sem internet'))));
}

const ROTAS = { '': telaInicio, novo: telaNovo, lista: telaLista, item: telaItem, editar: telaEditar, juntar: telaJuntar, organizar: telaOrganizar, conflito: telaConflito, ajustes: telaAjustes, copias: telaCopias, nomes: telaNomes, regras: telaRegras, zerar: telaZerar, assunto: telaAssunto, quadro: () => telaQuadro(itens, esperaVoce, novasCategorias().map(cartaoCategoria)), busca: () => telaBusca(() => itens), historico: () => telaHistorico(itens), arquivo: (mes) => telaArquivo(itens, mes) };
let desenho = 0, aberto = false;
const guardarOrigem = () => { if (!/^#\/(item|editar|conflito|juntar|organizar)\//.test(location.hash)) origem = location.hash || '#/'; };
guardarOrigem();
async function desenhar(trocou) {
  if (!aberto) return; // o banco ainda está abrindo; a primeira tela sai logo depois
  const meu = ++desenho, [, rota = '', ...args] = location.hash.slice(1).split('/');
  const n = await (ROTAS[rota] || telaInicio)(...args);
  if (meu !== desenho) return;
  tela.replaceChildren(n);
  caixaAviso.classList.toggle('alto', naInicial());
  if (trocou === true) { scrollTo(0, 0); tela.querySelector('h1')?.focus({ preventScroll: true }); }
}
addEventListener('hashchange', () => {
  const velho = caixaAviso.querySelector('.passa');
  if (velho && Date.now() - velho.dataset.em > 400) velho.remove();
  if (dialogo.open) dialogo.close(); todasPendencias = false; guardarOrigem(); desenhar(true); });

// Voltou para o app ou virou o minuto: a tela inicial acompanha a hora e o dia.
const naInicial = () => ['', '#', '#/'].includes(location.hash);
const instante = () => `${hoje()} ${agora()}`;
let minuto = instante();
const atualizarHora = () => { if (minuto !== instante() && naInicial() && !document.hidden) { minuto = instante(); desenhar(); } };
setInterval(atualizarHora, 10000);
document.addEventListener('visibilitychange', atualizarHora);

async function prepararOffline() {
  if (!('serviceWorker' in navigator)) return;
  const tinha = !!navigator.serviceWorker.controller;
  let pediu = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (pediu) location.reload(); });
  const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  const oferecer = () => {
    if (!reg.waiting || !navigator.serviceWorker.controller || caixaAviso.querySelector('.versao-nova')) return;
    caixaAviso.prepend(el('div', { class: 'versao-nova' }, el('span', {}, 'Versão nova do Niloflow'), bt('Atualizar', '', () => {
      if (location.hash.startsWith('#/editar/')) { avisar('Salve ou saia da edição antes de atualizar.'); return; }
      pediu = true; reg.waiting?.postMessage('trocar');
    })));
  };
  oferecer();
  reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', oferecer));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  if (!tinha) navigator.serviceWorker.ready.then(() => { if (location.hash === '#/ajustes') desenhar(); });
}

try {
  await banco.abrir();
  await reler();
  aberto = true;
  await desenhar();
  ligar(async (trouxe) => {
    if (trouxe) await reler();
    if (nuvem.novidade) { avisar(nuvem.novidade); nuvem.novidade = ''; }
    const rota = location.hash.split('/')[1] || '', escrevendo = ['novo', 'editar', 'busca', 'nomes', 'juntar', 'organizar', 'zerar'].includes(rota) || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || dialogo.open;
    tela.querySelector('.chega')?.dispatchEvent(new Event(trouxe ? 'chegou' : 'lendo'));
    const s = tela.querySelector('.secao-nuvem'), t = tela.querySelector('.nuvem');
    if (s) { s.replaceChildren(secaoNuvem()); const o = tela.querySelector('.onde .apoio'); if (o) o.textContent = ondeEstao(); }
    if (t) t.textContent = textoNuvem();
    if (trouxe && rota === 'busca') tela.querySelector('#q')?.dispatchEvent(new Event('input'));
    // Chegou algo do Drive: redesenha, menos quando você está escrevendo.
    if (!escrevendo && (trouxe || (rota === '' && nuvem.situacao === 'entrar' && !tela.querySelector('[href="#/ajustes"].bt')))) desenhar();
  });
} catch (e) {
  tela.replaceChildren(el('section', { class: 'bloco', style: 'padding-top:80px' }, el('h1', {}, 'Não consegui abrir seus dados'), el('p', { style: 'margin:10px 0 18px' }, `Feche o app por completo e abra de novo. Nada foi apagado. (${e?.name || 'erro'})`), bt('Tentar de novo', 'ambar largo', () => location.reload())));
}
prepararOffline().catch(() => {});
