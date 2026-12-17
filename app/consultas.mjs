// Quadro, busca e histórico: só mostram. Quem muda alguma coisa é a tela do item.
import { ANDAMENTO, andamento, buscar, categorias, colunas, destacar, historico, PRIORIDADES, QUEM, repeteTexto, TIPOS, trava } from './regras.mjs';
import { bt, el, icone, LUPA, minuscula, quandoTexto, SETA, topo } from './pecas.mjs';
import { dataCurta, hoje, MESES } from './tempo.mjs';

const tela = (...f) => el('div', { style: 'display:contents' }, ...f);
const seta = () => { const s = icone(SETA); s.setAttribute('width', 16); s.setAttribute('height', 16); s.style.flex = 'none'; return s; };
const mesTexto = (m, h) => { const n = MESES[Number(m.slice(5)) - 1]; return `${n[0].toUpperCase()}${n.slice(1)}${m.slice(0, 4) === h.slice(0, 4) ? '' : ` de ${m.slice(0, 4)}`}`; };

// Lembram a escolha enquanto o app está aberto, para você voltar de um item para o mesmo lugar.
let catAtual, rolagem = 0, termo = '', semanaAtual = null;

export function telaQuadro(itens, espera, sugestoes = []) {
  const cats = categorias(itens), n = cats.filter(([c]) => c).length;
  if (!cats.length) return tela(topo('Quadro', 'Nenhum item a fazer'), el('p', { class: 'bloco apoio', style: 'font-size:16px' }, 'Crie um registro e ele aparece aqui.'));
  if (!cats.some(([c]) => c === catAtual)) { catAtual = cats[0][0]; rolagem = 0; }
  const fichas = el('div', { class: 'fichas', role: 'group', 'aria-label': 'Categorias' }), quadro = el('div', { class: 'quadro', tabindex: 0, 'aria-label': 'Colunas do quadro' });
  quadro.addEventListener('scroll', () => { if (quadro.isConnected) rolagem = quadro.scrollLeft; }, { passive: true });
  const cartao = (x) => {
    const preso = trava(x, itens), et = x.etapas || [], feitas = et.filter((e) => e.feita).length;
    const sub = [x.tipo === 'projeto' && TIPOS.projeto, x.recorrencia ? `Repete ${minuscula(repeteTexto(x.recorrencia))}` : x.data || x.tipo !== 'projeto' ? (x.data ? quandoTexto(x, true) : 'Sem data') : null, x.prioridade && `prioridade ${PRIORIDADES[x.prioridade].toLowerCase()}`].filter(Boolean).join(', ');
    return el('a', { class: 'cartao', href: `#/item/${x.id}` }, el('div', { class: 'forte', style: 'line-height:1.25' }, x.titulo), el('div', { class: 'apoio', style: 'margin-top:5px' }, sub),
      espera(x) && el('div', { class: 'espera' }, 'Tem pergunta esperando você'),
      x.juntas && el('div', { style: 'margin-top:8px;font-size:14px' }, `${x.juntas.length + 1} anotações`),
      preso && el('div', { style: 'margin-top:8px;font-size:14px;color:var(--coral-texto)' }, `Depende de: ${minuscula(preso.titulo)}`),
      et.length > 0 && [el('div', { class: 'barra', 'aria-hidden': 'true' }, el('div', { style: `width:${(feitas / et.length) * 100}%` })), el('div', { style: 'margin-top:6px;font-size:14px' }, `${feitas} de ${et.length} ${et.length === 1 ? 'etapa' : 'etapas'}`)]);
  };
  const pintar = () => {
    fichas.replaceChildren(...cats.map(([c, q]) => el('button', { type: 'button', class: 'ficha', 'aria-pressed': String(c === catAtual), onclick: () => { catAtual = c; rolagem = 0; pintar(); quadro.scrollLeft = 0; } }, c || 'Aguardando', el('span', {}, ` ${q}`))));
    quadro.replaceChildren(...colunas(itens, catAtual).map(([k, l]) => el('section', { class: 'coluna' }, el('h2', {}, ANDAMENTO[k], el('span', {}, ` ${l.length}`)), l.length ? l.map(cartao) : el('p', { class: 'apoio', style: 'margin:0 4px 4px' }, 'Nada aqui'))));
  };
  pintar();
  requestAnimationFrame(() => { quadro.scrollLeft = rolagem; fichas.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
  return tela(topo('Quadro', n === 0 ? 'Nenhuma categoria ainda' : n === 1 ? '1 categoria' : `${n} categorias`), fichas, quadro,
    el('p', { class: 'apoio', style: 'margin:14px 20px 20px;font-size:15px' }, 'Deslize para ver Fazendo e Esperando resposta. Para mudar de coluna, abra o item.'), sugestoes);
}

// Recebe uma função, para buscar sempre na lista do momento.
export function telaBusca(lista) {
  const campo = el('input', { type: 'search', id: 'q', maxlength: 100, autocomplete: 'off', enterkeyhint: 'search', placeholder: 'Palavra ou categoria', oninput: () => { termo = campo.value; pintar(); } });
  campo.value = termo;
  const total = el('p', { role: 'status', style: 'margin:0 20px;color:var(--apoio)' }), caixa = el('div', { style: 'display:contents' });
  const marcado = (t, p) => destacar(t, p).map(([s, m]) => (m ? el('mark', {}, s) : s));
  // Mostra o pedaço do registro em que a palavra aparece, quando ela não está no título.
  const trecho = (x, p) => {
    for (const t of [x.frase, ...(x.juntas || []), ...(x.etapas || []).map((e) => e.texto)].filter(Boolean)) {
      const l = destacar(t, p.filter((q) => !destacar(x.titulo, [q]).some((d) => d[1])));
      const i = l.findIndex((d) => d[1]);
      if (i < 0) continue;
      const ini = Math.max(0, l.slice(0, i).reduce((a, d) => a + d[0].length, 0) - 25), corte = t.slice(ini, ini + 80);
      return [t === x.frase ? 'No registro: ' : x.juntas?.includes(t) ? 'Na anotação: ' : 'Na etapa: ', ini ? '...' : '', ...marcado(corte, p), ini + 80 < t.length ? '...' : ''];
    }
    return null;
  };
  const linha = (x, p) => {
    const ativo = x.estado === 'aberto', quando = ativo ? (x.recorrencia ? `Repete ${minuscula(repeteTexto(x.recorrencia))}${x.data ? `. Próximo: ${minuscula(dataCurta(x.data))}` : ''}` : quandoTexto(x, true)) : `${x.estado === 'concluido' ? 'Concluído' : 'Excluído'} em ${minuscula(dataCurta(hoje(x.estado === 'concluido' ? x.concluido_em : x.alterado_em)))}`.replace(/ em (hoje|ontem)$/, ' $1');
    const info = ativo ? `${ANDAMENTO[andamento(x)]}${x.responsavel && x.responsavel !== 'app' ? `, com ${x.responsavel === 'externo' ? 'alguém de fora' : QUEM[x.responsavel].toLowerCase()}` : ''}` : x.versao === 1 ? '1 versão guardada' : `${x.versao} versões guardadas`;
    const naoTitulo = !p.every((q) => destacar(x.titulo, [q]).some((d) => d[1])), t = naoTitulo && trecho(x, p);
    return el('a', { class: 'item achado', href: `#/item/${x.id}` }, el('div', {}, el('div', { class: 'forte', style: 'font-size:17px' }, marcado(x.titulo, p)), el('div', { class: 'apoio', style: 'margin-top:3px' }, quando), el('div', { style: 'margin-top:5px;font-size:14px' }, info, x.categoria && [', ', marcado(x.categoria, p)]), t && el('div', { style: 'margin-top:5px;font-size:14px' }, t)), seta());
  };
  const LIMITE = 100;
  function pintar() {
    const itens = lista(), r = buscar(itens, termo);
    if (!r) { total.textContent = itens.length ? 'Escreva uma palavra. Vale sem acento e procura também no histórico.' : 'Ainda não há registros para buscar.'; caixa.replaceChildren(); return; }
    const n = r.ativos.length + r.passados.length;
    total.textContent = n === 0 ? 'Nada encontrado. Tente uma palavra só, ou parte dela.' : n === 1 ? '1 resultado' : `${n} resultados`;
    const grupo = (l) => [l.slice(0, LIMITE).map((x) => linha(x, r.palavras)), l.length > LIMITE && el('p', { class: 'apoio', style: 'padding:14px 0' }, `Mostrando os primeiros ${LIMITE}. Escreva mais uma palavra para filtrar.`)];
    caixa.replaceChildren(...[r.ativos.length && el('section', { style: 'padding:18px 20px' }, el('h2', {}, 'Ativos'), grupo(r.ativos)), r.passados.length && el('section', { class: 'painel', style: 'margin-top:10px' }, el('h2', {}, 'No histórico'), grupo(r.passados))].filter(Boolean));
  }
  pintar();
  return tela(topo('Busca'), el('div', { class: 'campo-busca' }, icone(LUPA), el('label', { for: 'q', class: 'so-leitor' }, 'Buscar palavra'), campo), total, caixa);
}

const linhaFeita = ({ x, d }, h) => el('a', { class: 'feita', href: `#/item/${x.id}` }, el('span', {}, x.titulo), el('span', { class: 'apoio' }, x.estado === 'excluido' ? `Excluído, ${minuscula(diaCurto(d, h))}` : diaCurto(d, h)), seta());
const diaCurto = (d, h) => { const c = dataCurta(d, h); return /^(Hoje|Ontem)$/.test(c) ? c : `${Number(d.slice(8))} ${MESES[Number(d.slice(5, 7)) - 1].slice(0, 3)}`; };
const semanaTexto = (s) => { const [a, b] = [s.de, s.ate].map((d) => [Number(d.slice(8)), MESES[Number(d.slice(5, 7)) - 1]]); return s.de === s.ate ? `${a[0]} de ${a[1]}` : a[1] === b[1] ? `${a[0]} a ${b[0]} de ${b[1]}` : `${a[0]} de ${a[1]} a ${b[0]} de ${b[1]}`; };

export function telaHistorico(itens) {
  const h = hoje(), r = historico(itens, h), n = r.semanas.length, maior = Math.max(1, ...r.semanas.map((s) => s.itens.length)), ultima = n - 1;
  if (!r.semanas.some((s) => s.de === semanaAtual)) semanaAtual = null;
  const grafico = el('div', { class: 'semanas', role: 'group', 'aria-label': 'Concluídos por semana' }), lista = el('section', { style: 'padding:8px 20px 22px' });
  // Um nome por mês, na semana em que ele começa, sem encostar no próximo nome.
  const meses = [];
  r.semanas.forEach((s, i) => { const m = s.de.slice(0, 7); if (meses.at(-1)?.m !== m && i <= ultima - 3) { if (meses.length && i - meses.at(-1).i < 2) meses.pop(); meses.push({ m, i }); } });
  const rotulos = el('div', { class: 'meses', style: `grid-template-columns:repeat(${n},minmax(0,1fr))` }, meses.map(({ m, i }, k) => el('span', { style: `grid-column:${i + 1}/${(meses[k + 1]?.i ?? ultima - 2) + 1}` }, mesTexto(m, h).replace(/ de .*/, ''))), el('span', { style: `grid-column:${ultima - 1}/${n + 1};text-align:right` }, 'Esta semana'));
  const pintar = () => {
    grafico.replaceChildren(...r.semanas.map((s, i) => {
      const q = s.itens.length, escolhida = s.de === semanaAtual, forte = semanaAtual ? escolhida : i === ultima;
      return el('button', { type: 'button', 'aria-pressed': String(escolhida), 'aria-label': `${semanaTexto(s)}: ${q} ${q === 1 ? 'concluído' : 'concluídos'}`, onclick: () => { semanaAtual = escolhida ? null : s.de; pintar(); grafico.children[i].focus({ preventScroll: true }); } }, forte && el('b', {}, String(q)), q > 0 && el('i', { class: forte ? 'forte-b' : '', style: `height:${Math.max(6, Math.round((q / maior) * 112))}px` }));
    }));
    const mostra = [...r.semanas].reverse().filter((s) => (semanaAtual ? s.de === semanaAtual : s.itens.length));
    lista.replaceChildren(...(mostra.length ? mostra.flatMap((s) => [el('h3', { class: 'grupo' }, s.ate === h ? 'Esta semana' : semanaTexto(s)), ...(s.itens.length ? s.itens.map((f) => linhaFeita(f, h)) : [el('p', { class: 'apoio', style: 'padding:12px 0' }, 'Nada concluído nesta semana.')])]) : [el('p', { class: 'apoio', style: 'padding:12px 0;font-size:15px' }, 'Quando você concluir um item, ele aparece aqui.')]), ...(semanaAtual ? [bt('Ver todas as semanas', 'largo', () => { semanaAtual = null; pintar(); }, { style: 'margin-top:14px' })] : []));
  };
  pintar();
  const maiorMes = Math.max(1, ...r.arquivo.map((a) => a.itens.length));
  return tela(topo('Histórico', 'Nada aqui aparece no plano do dia'),
    el('section', { style: 'padding:4px 20px 0' }, el('h2', {}, r.total === 1 ? '1 concluído em 60 dias' : `${r.total} concluídos em 60 dias`), el('p', { style: 'margin:2px 0 10px;color:var(--apoio)' }, 'Por semana. Toque em uma para ver só ela.'), grafico, rotulos), lista,
    el('section', { class: 'painel' }, el('h2', {}, 'Arquivo'), el('p', { style: 'margin:4px 0 10px;color:var(--apoio)' }, r.arquivo.length ? 'Mais de 60 dias ou excluídos. Toque em um mês para ver.' : 'Aqui ficam os concluídos há mais de 60 dias e os excluídos.'),
      r.arquivo.map(({ mes, itens: l }) => el('a', { class: 'mes', href: `#/arquivo/${mes}`, 'aria-label': `${mesTexto(mes, h)}: ${l.length} ${l.length === 1 ? 'item' : 'itens'}` }, el('span', {}, mes.slice(0, 4) === h.slice(0, 4) ? mesTexto(mes, h) : `${mesTexto(mes, h).slice(0, 3)} ${mes.slice(0, 4)}`), el('span', { 'aria-hidden': 'true' }, el('i', { style: `width:${(l.length / maiorMes) * 100}%` })), el('span', {}, String(l.length))))));
}

export function telaArquivo(itens, mes = '') {
  const h = hoje(), a = historico(itens, h).arquivo.find((m) => m.mes === mes);
  return tela(topo(a ? mesTexto(mes, h) : 'Arquivo', 'Concluídos há mais de 60 dias e excluídos', '#/historico'), el('section', { class: 'bloco', style: 'padding-bottom:40px' }, a ? a.itens.map((f) => linhaFeita(f, h)) : el('p', { class: 'apoio' }, 'Nada neste mês.')));
}
