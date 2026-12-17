// Esconde nomes, números e contatos antes de qualquer texto ir para a IA, e põe de volta na resposta.
import { simples } from './entender.mjs';
import { MESES, SEMANA } from './tempo.mjs';

// Palavras com maiúscula que não são de pessoa. Na dúvida, o app esconde.
const COMUNS = new Set([...MESES, ...SEMANA, 'natal', 'pascoa', 'carnaval', 'family', 'google', 'drive', 'gmail', 'iphone', 'whatsapp', 'detran', 'cnh', 'ipva', 'iptu', 'rg', 'cpf', 'pix', 'internet', 'wifi', 'uber', 'ifood', 'netflix', 'spotify', 'correios', 'receita', 'federal', 'black', 'friday', 'ano', 'novo', 'hoje', 'amanha', 'ideia', 'urgente', 'importante'].map(simples));

export function esconder(textos, pessoas = [], conhecidas = []) {
  const mapa = new Map(), nomes = new Set(pessoas.flatMap((p) => simples(p).split(/[^a-z]+/)).filter((p) => p.length > 1)), livres = new Set([...COMUNS, ...conhecidas.flatMap((c) => simples(c).split(/[^a-z]+/))]);
  const ficha = (tipo, original) => {
    const k = `${tipo}|${simples(original)}`;
    if (!mapa.has(k)) mapa.set(k, { ficha: `${tipo} ${[...mapa.keys()].filter((x) => x.startsWith(`${tipo}|`)).length + 1}`, original });
    return mapa.get(k).ficha;
  };
  const um = (t) => t
    .replace(/\S+@\S+\.\S+|https?:\/\/\S+|www\.\S+/g, (m) => ficha('Contato', m))
    .replace(/R\$ ?\d[\d.,]*\d|R\$ ?\d|\b\d[\d.]*(?:,\d{1,2})? reais\b/gi, (m) => ficha('Valor', m))
    .replace(/\+?\(?\d[\d().\-/ ]{6,}\d/g, (m) => ((m.match(/\d/g) || []).length >= 8 && !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(m) ? ficha('Número', m) : m))
    .replace(/\d{5,}/g, (m) => ficha('Número', m))
    .replace(/[\p{L}][\p{L}'-]*/gu, (m, i, tudo) => {
      const s = simples(m);
      if (nomes.has(s)) return ficha('Pessoa', m);
      if (/^(?:Pessoa|Valor|Número|Contato)$/.test(m) && /^ \d/.test(tudo.slice(i + m.length))) return m;
      const comeco = !/\S/.test(tudo.slice(0, i)) || /[.!?:]\s*$/.test(tudo.slice(0, i));
      return !comeco && /^\p{Lu}\p{Ll}/u.test(m) && !livres.has(s) ? ficha('Pessoa', m) : m;
    });
  return { textos: textos.map(um), mostrar: (t) => [...mapa.values()].sort((a, b) => b.ficha.length - a.ficha.length).reduce((r, { ficha: f, original }) => r.replace(new RegExp(`${f}(?!\\d)`, 'gi'), () => original), t) };
}
