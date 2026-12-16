// Telas. Todo texto da pessoa entra como texto puro, nunca como HTML.
import * as banco from './dados.mjs';
import { entender } from './entender.mjs';
import { abertos, chaveConflito, conflitos, dinheiro, doGrupo, faltaDepois, GRUPOS, oQueMudou, pendencias, pergunta, planoDoDia, PRIORIDADES, QUEM, repeteTexto, REPETE, responder, TIPOS } from './regras.mjs';
import { agora, dataCurta, dataLonga, duracaoTexto, hoje, horaDe, minutos, SEMANA, somar } from './tempo.mjs';
import { fecharMicrofone, ouvir } from './voz.mjs';

const VERSAO = '0.3';
const tela = document.getElementById('tela'), caixaAviso = document.getElementById('aviso'), dialogo = document.getElementById('pergunta');
let itens = [], pararVoz = null, todasPendencias = false;

function el(tag, attrs = {}, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v !== null && v !== undefined) n.setAttribute(k, v);
  }
  n.append(...filhos.flat().filter((f) => f !== null && f !== undefined && f !== false));
  return n;
}
function svg(tag, attrs, ...filhos) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...filhos);
  return n;
}
const icone = (d) => svg('svg', { 'aria-hidden': 'true', width: 20, height: 20, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg('path', { d }));
const VOLTAR = 'M12.5 4l-6 6 6 6', MIC = 'M10 2a3 3 0 0 1 3 3v4a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3zM4 9.5a6 6 0 0 0 12 0M10 15.5V18';
const AJUSTES = 'M10 7.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2zM10 4.2a5.8 5.8 0 1 0 0 11.6 5.8 5.8 0 0 0 0-11.6zM10 2v2.2M10 15.8V18M2 10h2.2M15.8 10H18M4.3 4.3l1.6 1.6M14.1 14.1l1.6 1.6M4.3 15.7l1.6-1.6M14.1 5.9l1.6-1.6';

const bt = (texto, classe, onclick, extra = {}) => el('button', { type: 'button', class: `bt ${classe}`, onclick, ...extra }, texto);
const linkBt = (texto, classe, href) => el('a', { class: `bt ${classe}`, href }, texto);
const ir = (h) => { location.hash = h; };
const topo = (titulo, sub, volta = '#/') => el('header', { class: 'topo' }, el('a', { class: 'redondo', href: volta, 'aria-label': 'Voltar' }, icone(VOLTAR)), el('div', {}, el('h1', { tabindex: -1 }, titulo), sub && el('p', { class: 'apoio mude' }, sub)));
const duasLinhas = (a, b) => el('div', {}, el('div', { class: 'forte' }, a), b && el('div', { class: 'apoio mude' }, b));
const minuscula = (s) => s[0].toLowerCase() + s.slice(1);
const quandoTexto = (x, longo) => {
  if (!x.data) return x.hora ? `Dia a definir, às ${x.hora}` : 'Sem data';
  const d = `${x.prazo ? 'Até ' : ''}${longo && !x.prazo ? dataLonga(x.data) : x.prazo ? minuscula(dataCurta(x.data)) : dataCurta(x.data)}`;
  if (!x.hora) return d;
  return x.duracao_min ? `${d}, das ${x.hora} às ${horaDe(minutos(x.hora) + x.duracao_min)}` : `${d}, às ${x.hora}`;
};
const momento = (t) => `${dataCurta(hoje(t))} às ${agora(t)}`;
const ESTADO = { aberto: 'a fazer', concluido: 'concluído', excluido: 'excluído' };

// Avisos curtos embaixo. Com ação, ficam mais tempo na tela.
let relogio;
function avisar(texto, acao, aoTocar) {
  clearTimeout(relogio);
  caixaAviso.querySelector('.passa')?.remove();
  const n = el('div', { class: 'passa', 'data-em': Date.now() }, el('span', {}, texto), acao && bt(acao, '', () => { n.remove(); aoTocar(); }));
  caixaAviso.append(n);
  relogio = setTimeout(() => n.remove(), acao ? 8000 : 4000);
}
function confirmar(titulo, texto, sim) {
  return new Promise((ok) => {
    const fim = (v) => { dialogo.close(); ok(v); };
    dialogo.oncancel = () => ok(false);
    dialogo.replaceChildren(el('h2', {}, titulo), el('p', {}, texto), el('div', { class: 'lado' }, bt('Voltar', '', () => fim(false)), bt(sim, 'coral', () => fim(true))));
    dialogo.showModal();
  });
}

// Toda gravação passa por aqui: se falhar, a pessoa fica sabendo e a tela não finge que deu certo.
let gravando = false;
async function gravar(f) {
  if (gravando) return undefined;
  gravando = true;
  try { const r = await f(); itens = await banco.todos(); return r ?? true; } catch (e) { avisar(`Não gravou (${e?.name || 'erro'}). Tente de novo.`); return undefined; } finally { gravando = false; }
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
    const feito = x.estado === 'concluido', bate = emConflito.get(x.id);
    const sub = feito ? 'Feito' : bate ? `Tem conflito às ${bate}` : pergunta(x, hoje()) ? pergunta(x, hoje()).texto : x.hora ? [x.duracao_min && duracaoTexto(x.duracao_min), x.categoria].filter(Boolean).join(', ') || (x.prazo ? 'Prazo' : '') : 'Sem horário';
    return el('a', { class: `vez${feito ? ' feito' : ''}${i === proximo ? ' agora' : ''}`, href: `#/item/${x.id}` }, el('b', {}, x.hora || 'Hoje'), el('span', {}),
      el('span', {}, el('span', { class: 'nome' }, x.titulo), sub && el('small', { class: bate && !feito ? 'bate' : '' }, sub)),
      x.prioridade && el('em', { class: !feito && (x.prioridade === 'alta' || x.prioridade === 'critica') ? 'alta' : '' }, PRIORIDADES[x.prioridade]));
  }));
}

function telaInicio() {
  const h = hoje(), plano = planoDoDia(itens, h), pend = pendencias(itens, h), bate = new Map();
  for (const [a, b] of conflitos(itens)) { const t = b.hora; bate.set(a.id, t); bate.set(b.id, t); }
  const botao = (p) => (p.tipo === 'conflito' ? linkBt('Resolver', 'coral', `#/conflito/${p.a.id}/${p.b.id}`) : linkBt(p.tipo === 'pergunta' ? 'Responder' : 'Abrir', '', `#/item/${p.x.id}`));
  const mostra = todasPendencias ? pend : pend.slice(0, 4), resto = pend.length - mostra.length;
  const d = dataLonga(h).replace('Hoje, ', ''), dia = SEMANA[new Date(`${h}T12:00:00Z`).getUTCDay()];
  return el('div', { class: 'inicio', style: 'display:contents' },
    el('header', { class: 'topo', style: 'align-items:flex-start' }, el('div', {}, el('h1', { tabindex: -1 }, `${dia[0].toUpperCase()}${dia.slice(1)}, ${d}`), el('p', { class: 'apoio', style: 'margin-top:6px' }, 'Salvo só neste iPhone')), el('a', { class: 'redondo', href: '#/ajustes', 'aria-label': 'Ajustes' }, icone(AJUSTES))),
    plano.length ? rioDoDia(plano, bate) : el('section', { class: 'vazio' }, el('p', { class: 'nome' }, 'Nada para hoje'), el('p', { class: 'apoio', style: 'margin-top:4px' }, abertos(itens).length ? 'O que você tem para depois está na visão geral.' : 'Toque em Novo registro e fale ou escreva o que precisa fazer.')),
    pend.length > 0 && el('section', { class: 'painel', style: 'flex:none;padding-bottom:10px' }, el('h2', { style: 'margin-bottom:4px' }, pend.length === 1 ? '1 pendência' : `${pend.length} pendências`),
      mostra.map((p) => el('div', { class: 'linha' }, duasLinhas(p.titulo, p.quem), botao(p))),
      resto > 0 && bt(resto === 1 ? 'Ver mais 1' : `Ver mais ${resto}`, 'largo', () => { todasPendencias = true; desenhar(); }, { style: 'margin:6px 0' })),
    el('section', { class: 'numeros' }, el('h2', {}, 'Visão geral'), ['proximos', 'provisionados', 'recorrentes', 'categorias', 'provisorios', 'concluidos'].map((g) => {
      const l = doGrupo(itens, g, h), n = g === 'categorias' ? new Set(l.map((x) => x.categoria)).size : l.length;
      return el('a', { href: `#/lista/${g}` }, el('b', {}, String(n)), el('span', {}, GRUPOS[g][0]));
    })),
    el('div', { class: 'fixo' }, linkBt('Novo registro', 'ambar largo', '#/novo')));
}

// Botões de resposta em um toque, para o que ficou faltando.
function questao(x, depois) {
  const p = pergunta(x, hoje());
  if (!p) return null;
  const enviar = async (v) => {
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
  caixa.append(el('div', { class: `opcoes${p.varios ? ' dias' : ''}` }, opcoes));
  return { texto: p.texto, caixa };
}

const rascunho = { ler() { try { return localStorage.getItem('niloflow-rascunho') || ''; } catch { return ''; } }, gravar(t) { try { if (t) localStorage.setItem('niloflow-rascunho', t); else localStorage.removeItem('niloflow-rascunho'); } catch {} } };

function telaNovo() {
  let porVoz = false;
  const campo = el('textarea', { id: 'texto', maxlength: 2000, oninput: () => { rascunho.gravar(campo.value); if (!campo.value.trim()) porVoz = false; } });
  campo.value = rascunho.ler();
  const andamento = el('p', { class: 'apoio', role: 'status', style: 'margin:10px 0 14px;font-size:15px' }, 'Confira o texto. Nada é salvo antes do seu toque.');
  const rotuloMic = el('span', {}, 'Falar'), mic = bt('', 'lilas largo', () => {
    if (pararVoz) { rotuloMic.textContent = 'Terminando'; pararVoz(); return; }
    salvar.disabled = true;
    const volta = async (t, falhou) => {
      pararVoz = null; mic.setAttribute('aria-pressed', 'false'); salvar.disabled = false;
      if (t) { const antes = campo.value.trim(); campo.value = antes ? `${antes} ${t}` : t; porVoz = true; rascunho.gravar(campo.value); }
      if (falhou) avisar('O microfone não respondeu.', 'Recarregar', () => location.reload());
      // Um ditado por vez: o próximo só é liberado com o microfone fechado.
      mic.disabled = true; rotuloMic.textContent = 'Fechando o microfone';
      await fecharMicrofone(renovarEndereco);
      mic.disabled = false; rotuloMic.textContent = 'Falar';
    };
    pararVoz = ouvir((t) => { andamento.textContent = t; }, volta, renovarEndereco);
    if (pararVoz) { rotuloMic.textContent = 'Parar'; mic.setAttribute('aria-pressed', 'true'); } else salvar.disabled = false;
  }, { 'aria-pressed': 'false' });
  mic.append(icone(MIC), rotuloMic);
  const salvar = bt('Salvar registro', 'ambar largo', async () => {
    const texto = campo.value.trim().replace(/\s+/g, ' ');
    if (!texto) { andamento.textContent = 'Escreva ou fale algo antes de salvar.'; return; }
    salvar.disabled = true;
    const novo = await gravar(() => banco.criar({ ...entender(texto, hoje(), agora()), frase: texto, por_voz: porVoz }, porVoz ? 'Criado por voz' : 'Criado por texto'));
    salvar.disabled = false;
    if (!novo) return;
    campo.value = ''; porVoz = false; rascunho.gravar('');
    andamento.textContent = `Salvo: ${novo.titulo}${novo.data ? `, ${minuscula(quandoTexto(novo))}` : ''}.`;
    navigator.storage?.persist?.().catch(() => {});
    pintar(novo.id);
  }, { style: 'margin-top:10px' });
  const painel = el('section', { class: 'painel' });
  function pintar(primeiro) {
    const l = abertos(itens).filter((x) => pergunta(x, hoje())).sort((a, b) => (b.id === primeiro) - (a.id === primeiro) || b.criado_em - a.criado_em);
    const novos = itens.filter((x) => x.estado === 'aberto').sort((a, b) => b.criado_em - a.criado_em).slice(0, 3);
    if (l.length) {
      painel.replaceChildren(el('h2', {}, 'Só falta um toque'), el('p', { class: 'apoio', style: 'margin:4px 0 14px;font-size:15px' }, 'Já estão salvos. Responda para completar.'), ...l.map((x) => { const q = questao(x, (n) => { avisar(pergunta(n, hoje()) ? 'Anotado. Falta mais uma resposta.' : `Pronto: ${n.titulo}, ${minuscula(quandoTexto(n))}`); pintar(n.id); }); return el('div', { class: 'questao' }, el('a', { href: `#/item/${x.id}` }, duasLinhas(`${x.titulo}${x.data || x.hora ? `, ${minuscula(quandoTexto(x))}` : ''}`, q.texto)), q.caixa); }));
    } else painel.replaceChildren(el('h2', { style: 'margin-bottom:6px' }, novos.length ? 'Últimos registros' : 'Exemplos'), ...(novos.length ? novos.map(linhaItem) : ['Dentista dia 10 às 15h, uma hora', 'Comprar pão amanhã', 'Tirar o lixo toda terça e quinta'].map((t) => el('p', { class: 'apoio', style: 'padding:8px 0;font-size:15px' }, t))));
  }
  pintar();
  return el('div', { style: 'display:contents' }, topo('Novo registro'), el('section', { style: 'padding:4px 20px 22px' }, el('label', { for: 'texto', style: 'margin:0 0 8px' }, 'Fale ou digite'), campo, andamento, mic, salvar), painel);
}

const linhaItem = (x) => el('a', { class: 'item', href: `#/item/${x.id}` }, duasLinhas(x.titulo, x.estado === 'concluido' ? `Concluído ${minuscula(momento(x.concluido_em))}` : [quandoTexto(x), x.recorrencia && minuscula(repeteTexto(x.recorrencia))].filter(Boolean).join(', ')), x.prioridade && el('em', {}, PRIORIDADES[x.prioridade]));

function telaLista(g) {
  if (!GRUPOS[g]) return telaInicio();
  const l = doGrupo(itens, g, hoje()), [nome, sub] = GRUPOS[g];
  const corpo = g === 'categorias' ? [...new Set(l.map((x) => x.categoria))].sort((a, b) => a.localeCompare(b, 'pt-BR')).map((c) => [el('h2', {}, c), l.filter((x) => x.categoria === c).map(linhaItem)]) : l.map(linhaItem);
  return el('div', { style: 'display:contents' }, topo(nome, sub, g === 'excluidos' ? '#/ajustes' : '#/'), el('section', { class: 'bloco lista', style: 'padding-bottom:40px' }, l.length ? corpo : el('p', { class: 'apoio', style: 'font-size:16px' }, g === 'categorias' ? 'Nenhuma categoria ainda. Para criar, abra um item, toque em Editar e escreva a categoria.' : 'Nada aqui agora.')));
}

async function telaItem(id) {
  const x = itens.find((i) => i.id === id);
  if (!x) return el('div', { style: 'display:contents' }, topo('Item não encontrado'), el('p', { class: 'bloco apoio' }, 'Ele pode ter sido apagado.'));
  const vs = await banco.versoes(id), aberto = x.estado === 'aberto', q = aberto && questao(x, () => desenhar());
  const linha = (a, b) => b && el('div', {}, el('dt', {}, a), el('dd', {}, b));
  const bate = conflitos(itens).filter((p) => p.some((i) => i.id === id)).map(([a, b]) => { const o = a.id === id ? b : a; return el('div', { class: 'bate-aviso linha' }, duasLinhas(`Bate com ${o.titulo}`, `${dataCurta(o.data)}, às ${o.hora}`), linkBt('Resolver', 'coral', `#/conflito/${a.id}/${b.id}`)); });
  const alto = 76, rio = svg('svg', { 'aria-hidden': 'true', width: 44, height: vs.length * alto, viewBox: `0 0 44 ${vs.length * alto}`, fill: 'none' }, svg('path', { d: caminhoRio(vs.length, alto, 38, true, 12, 32), stroke: '#A18CDB', 'stroke-width': 14, 'stroke-linecap': 'round' }));
  vs.forEach((v, i) => rio.append(svg('circle', { cx: i % 2 ? 32 : 12, cy: 38 + i * alto, ...(i ? { r: 4, fill: '#241B38' } : { r: 9, fill: '#30254A', stroke: '#E6DEFF', 'stroke-width': 5 }) })));
  const restaurar = async (v) => {
    const ok = await gravar(() => banco.alterar(id, () => ({ ...v.item, ...(v.item.estado === 'excluido' ? { estado: 'aberto' } : {}) }), `Voltou para a versão ${v.versao}`));
    if (ok) { avisar('Restaurado. A versão anterior continua na lista.'); desenhar(); }
  };
  const concluir = async () => { const r = await gravar(() => banco.concluir(id, hoje())); if (r) { avisar(r.vez ? `Feito. Próxima: ${minuscula(dataCurta(r.item.data))}` : 'Concluído', 'Desfazer', async () => { if (await gravar(() => banco.desfazerConclusao(r))) desenhar(); }); ir('#/'); } };
  const estado = async (m, resumo, aviso, sair) => { if (await gravar(() => banco.alterar(id, () => m, resumo))) { if (sair) { avisar(aviso, 'Desfazer', async () => { if (await gravar(() => banco.alterar(id, () => ({ estado: x.estado }), 'Exclusão desfeita'))) desenhar(); }); ir('#/'); } else { avisar(aviso); desenhar(); } } };
  const apagar = async () => {
    const vezes = itens.filter((i) => i.vez_de === id).length;
    if (!await confirmar('Apagar definitivamente?', `"${x.titulo}" some deste iPhone com ${vs.length === 1 ? 'a sua versão' : `as ${vs.length} versões`}${vezes ? ` e ${vezes === 1 ? 'a vez já concluída' : `as ${vezes} vezes já concluídas`}` : ''}. Não tem volta.`, 'Apagar')) return;
    if (await gravar(() => banco.apagar(id))) { avisar('Apagado'); ir('#/'); }
  };
  return el('div', { style: 'display:contents' }, topo(x.titulo, `${x.tipo ? TIPOS[x.tipo] : 'Registro'}, ${ESTADO[x.estado]}`),
    bate,
    q && el('section', { class: 'bloco', style: 'padding-top:4px' }, el('h2', {}, q.texto), q.caixa),
    el('dl', { style: 'margin:6px 20px 0' }, linha('Quando', quandoTexto(x, true)), !x.hora || x.duracao_min ? null : linha('Duração', 'A definir'), linha('Prioridade', x.prioridade ? PRIORIDADES[x.prioridade] : 'Não definida'), linha('Categoria', x.categoria || 'Aguardando categoria'), linha('Está com', QUEM[x.responsavel]), linha('Repete', repeteTexto(x.recorrencia)), x.valor !== null && x.valor !== undefined && linha('Valor', dinheiro(x.valor))),
    el('section', { class: 'bloco', style: 'padding-top:16px;padding-bottom:0' }, el('h2', { style: 'font-size:16px;margin-bottom:4px' }, 'Por que está assim'), el('p', { style: 'color:var(--apoio)' }, [...(x.fixos?.length ? ['Você ajustou este item à mão.'] : x.motivos || []), `Você ${x.por_voz ? 'falou' : 'escreveu'}: "${x.frase}"`].join(' '))),
    el('div', { class: 'lado', style: 'padding:18px 20px' }, aberto ? [bt('Concluir', 'ambar', concluir, { style: 'min-height:50px' }), linkBt('Editar', '', `#/editar/${id}`)] : bt(x.estado === 'concluido' ? 'Reabrir' : 'Recuperar', 'ambar', () => estado({ estado: 'aberto', concluido_em: null }, x.estado === 'concluido' ? 'Reaberto' : 'Recuperado', 'Voltou para a lista'), { style: 'min-height:50px' })),
    el('section', { class: 'painel' }, el('h2', {}, 'Versões'), el('div', { class: 'versoes' }, rio, vs.map((v, i) => el('div', { class: 'linha versao' }, duasLinhas(v.resumo, `${momento(v.em)}, por ${v.por}${i ? '' : '. Versão atual'}`), i > 0 && bt('Restaurar', '', () => restaurar(v), { style: 'padding:0 12px', 'aria-label': `Restaurar versão ${v.versao}` })))),
      el('div', { class: 'pilha' }, x.estado !== 'excluido' && [bt('Excluir', 'largo', () => estado({ estado: 'excluido' }, 'Excluído', 'Excluído', true)), el('p', { class: 'apoio' }, 'Sai das telas. Dá para recuperar em Ajustes.')], bt('Apagar definitivamente', 'vazado largo', apagar), el('p', { class: 'apoio' }, 'Remove o item e as versões. Não tem volta.'))));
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
  const cats = [...new Set(itens.map((i) => i.categoria).filter(Boolean))].sort();
  const form = el('form', { class: 'bloco', style: 'padding-top:0;padding-bottom:calc(env(safe-area-inset-bottom) + 30px)', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form)), limpo = (s) => s.trim().replace(/\s+/g, ' ');
    const dur = v.duracao_min ? Number(v.duracao_min) : null, valor = v.valor ? Number(v.valor.replace(/[R$\s]/gi, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) : null;
    if (!limpo(v.titulo)) return avisar('Escreva um título.');
    if (dur !== null && !(Number.isInteger(dur) && dur >= 1 && dur <= 1440)) return avisar('A duração vai de 1 a 1440 minutos.');
    if (valor !== null && !(valor >= 0)) return avisar('Confira o valor. Exemplo: 1.250,00');
    const categoria = cats.find((c) => c.localeCompare(limpo(v.categoria), 'pt-BR', { sensitivity: 'base' }) === 0) || limpo(v.categoria) || null;
    const m = { titulo: limpo(v.titulo), tipo: v.tipo || null, data: v.data || null, hora: v.hora || null, duracao_min: dur, prioridade: v.prioridade || null, categoria, responsavel: v.responsavel, valor };
    const ok = await gravar(() => banco.alterar(id, (a) => {
      let r = null;
      if (v.recorrencia) {
        r = { tipo: v.recorrencia };
        if (r.tipo === 'semanal') r.dias = [...dias].sort();
        if (r.tipo === 'mensal' && m.data) r.dia = a.data === m.data && a.recorrencia?.dia ? a.recorrencia.dia : Number(m.data.slice(8));
      }
      const b = { ...m, recorrencia: r, prazo: !!(a.prazo && m.data) };
      const mudou = Object.keys(b).filter((k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null));
      return { ...b, falta: faltaDepois(b, a), fixos: fixar(a, mudou) };
    }, comResumo));
    if (ok) { avisar('Alterações salvas'); ir(`#/item/${id}`); }
    return undefined;
  } },
  texto('titulo', 'Título', x.titulo, { maxlength: 200 }), escolha('tipo', 'Tipo', x.tipo, TIPOS, 'Não definido'),
  el('div', { class: 'lado' }, el('div', { style: 'min-width:0' }, texto('data', 'Dia', x.data, { type: 'date' })), el('div', { style: 'min-width:0' }, texto('hora', 'Horário', x.hora, { type: 'time' }))),
  el('div', { class: 'lado' }, el('div', { style: 'min-width:0' }, texto('duracao_min', 'Duração em minutos', x.duracao_min, { inputmode: 'numeric' })), el('div', { style: 'min-width:0' }, escolha('prioridade', 'Prioridade', x.prioridade, PRIORIDADES, 'Não definida'))),
  texto('categoria', 'Categoria', x.categoria, { maxlength: 40, list: 'cats', autocomplete: 'off' }), el('datalist', { id: 'cats' }, cats.map((c) => el('option', { value: c }))),
  escolha('responsavel', 'Está com', x.responsavel, QUEM), rep, caixaDias,
  texto('valor', 'Valor em reais, se tiver', x.valor !== null && x.valor !== undefined ? x.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '', { inputmode: 'decimal' }),
  el('button', { class: 'bt ambar largo', style: 'margin-top:24px' }, 'Salvar alterações'));
  return el('div', { style: 'display:contents' }, topo('Editar', null, `#/item/${id}`), form);
}

function telaConflito(a, b) {
  const par = conflitos(itens).find((p) => p[0].id === a && p[1].id === b);
  if (!par) return el('div', { style: 'display:contents' }, topo('Conflito resolvido'), el('p', { class: 'bloco apoio', style: 'font-size:16px' }, 'Esses dois horários não batem mais.'));
  const manter = async () => { if (await gravar(() => banco.alterar(a, (x) => ({ aceitos: [...(x.aceitos || []), chaveConflito(...par)] }), `Mantido junto com ${par[1].titulo}`))) { avisar('Certo, os dois ficam. Se um horário mudar, eu aviso de novo.'); ir('#/'); } };
  return el('div', { style: 'display:contents' }, topo('Dois compromissos no mesmo horário', dataLonga(par[1].data)),
    el('section', { class: 'bloco' }, par.map((x) => el('div', { class: 'item' }, duasLinhas(x.titulo, quandoTexto(x)), linkBt('Mudar', '', `#/editar/${x.id}`)))),
    el('section', { class: 'bloco' }, bt('Manter os dois', 'ambar largo', manter), el('p', { class: 'apoio', style: 'margin-top:10px' }, 'O app nunca muda um horário sozinho.')));
}

function telaAjustes() {
  const exc = doGrupo(itens, 'excluidos', hoje()).length;
  return el('div', { style: 'display:contents' }, topo('Ajustes'),
    el('section', { class: 'bloco' }, el('h2', {}, 'Seus dados'), el('div', { class: 'item' }, duasLinhas(`${itens.length} ${itens.length === 1 ? 'item guardado' : 'itens guardados'}`, 'Só neste iPhone. Ainda sem cópia no Drive')), el('div', { class: 'item' }, duasLinhas(`${exc} ${exc === 1 ? 'item excluído' : 'itens excluídos'}`, 'Dá para recuperar'), exc > 0 && linkBt('Ver', '', '#/lista/excluidos'))),
    el('section', { class: 'bloco' }, el('h2', {}, 'App'), el('div', { class: 'item' }, duasLinhas(`Versão ${VERSAO}`, navigator.serviceWorker?.controller ? 'Pronto para usar sem internet' : 'Preparando o uso sem internet'))));
}

const ROTAS = { '': telaInicio, novo: telaNovo, lista: telaLista, item: telaItem, editar: telaEditar, conflito: telaConflito, ajustes: telaAjustes };
let desenho = 0;
async function desenhar(trocou) {
  const meu = ++desenho, [, rota = '', ...args] = location.hash.slice(1).split('/');
  const n = await (ROTAS[rota] || telaInicio)(...args);
  if (meu !== desenho) return;
  tela.replaceChildren(n);
  caixaAviso.classList.toggle('alto', naInicial());
  if (trocou === true) { scrollTo(0, 0); tela.querySelector('h1')?.focus({ preventScroll: true }); }
}

// Sai do endereço da tela e volta, sem redesenhar e sem criar passo no "voltar".
let renovando = false;
async function renovarEndereco() {
  if (renovando || location.hash !== '#/novo') return;
  renovando = true;
  const trocar = (h) => new Promise((f) => { const t = setTimeout(f, 500); addEventListener('hashchange', () => { clearTimeout(t); f(); }, { once: true }); location.replace(h); });
  await trocar('#/pausa');
  if (location.hash === '#/pausa') await trocar('#/novo');
  renovando = false;
}

addEventListener('hashchange', () => {
  if (renovando && ['#/pausa', '#/novo'].includes(location.hash)) return;
  const velho = caixaAviso.querySelector('.passa');
  if (velho && Date.now() - velho.dataset.em > 400) velho.remove();
  pararVoz?.(true); pararVoz = null; if (dialogo.open) dialogo.close(); todasPendencias = false; desenhar(true); });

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
  itens = await banco.todos();
  await desenhar();
} catch (e) {
  tela.replaceChildren(el('section', { class: 'bloco', style: 'padding-top:80px' }, el('h1', {}, 'Não consegui abrir seus dados'), el('p', { style: 'margin:10px 0 18px' }, `Feche o app por completo e abra de novo. Nada foi apagado. (${e?.name || 'erro'})`), bt('Tentar de novo', 'ambar largo', () => location.reload())));
}
prepararOffline().catch(() => {});
