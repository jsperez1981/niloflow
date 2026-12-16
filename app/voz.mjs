// A fala só devolve texto. Quem salva é a pessoa, pelo botão. O áudio não é guardado.
// No iPhone, um ditado logo depois do outro pode começar mudo, sem erro nenhum. Por isso o app
// espera a escuta anterior fechar e, se a nova não der sinal, liga de novo sozinho.
const TECLADO = 'Use o microfone do teclado neste mesmo campo.';
const MOTIVOS = { 'not-allowed': 'O iPhone não liberou o microfone.', 'service-not-allowed': 'O reconhecimento de voz não está disponível agora.', network: 'O reconhecimento de voz precisou de internet.', 'no-speech': 'Não ouvi nada.' };
const SEM_VOLTA = new Set(['not-allowed', 'service-not-allowed', 'network', 'language-not-supported']);
const TENTATIVAS = 3;

const dormir = (ms) => new Promise((f) => setTimeout(f, ms));
let anterior = null; // a última escuta, até o iPhone avisar que ela fechou

async function fecharAnterior() {
  const a = anterior;
  if (!a) return;
  try { a.rec.abort(); } catch {}
  await Promise.race([a.fechou, dormir(1500)]);
  if (anterior === a) anterior = null;
  await dormir(250);
}

// aviso(texto) mostra o andamento; fim(texto) entrega o que foi ouvido.
// Devolve parar(descartar), ou null se não há microfone no app.
export function ouvir(aviso, fim) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { aviso(`Este navegador não tem microfone no app. ${TECLADO}`); return null; }
  let ouvido = '', pronto = false, parando = false, atual = null, tentativa = 0, relogio, passos = '';

  const marcar = (ms, f) => { clearTimeout(relogio); relogio = setTimeout(f, ms); };
  const acabar = (erro) => {
    if (pronto) return;
    pronto = true;
    clearTimeout(relogio);
    const texto = ouvido.trim();
    if (texto) aviso('Confira o texto, corrija se precisar e toque em Salvar registro.');
    else if (parando && !erro) aviso(`Não ouvi nada. Toque em Falar e tente de novo. (${passos})`);
    else aviso(`${MOTIVOS[erro] || 'Não consegui ouvir.'} Toque em Falar de novo. Se não der, use o microfone do teclado neste mesmo campo. (${passos})`);
    fim(texto);
  };
  const deNovo = (erro) => {
    if (pronto) return;
    if (parando || ouvido || SEM_VOLTA.has(erro) || tentativa >= TENTATIVAS) { acabar(erro); return; }
    ligar();
  };

  async function ligar() {
    tentativa++;
    const minha = tentativa;
    clearTimeout(relogio);
    if (anterior) { aviso('Preparando o microfone.'); await fecharAnterior(); }
    if (pronto || parando || minha !== tentativa) { if (parando) acabar(); return; }
    const rec = new SR();
    let avisarFechou;
    atual = anterior = { rec, fechou: new Promise((f) => { avisarFechou = f; }) };
    const eu = atual, vale = () => !pronto && eu === atual;
    let falha;
    passos += `${passos ? ' ' : ''}${minha}:`;
    rec.lang = 'pt-BR';
    rec.interimResults = true;
    rec.onstart = () => {
      if (!vale()) return;
      passos += 'i';
      if (parando) return;
      aviso('Ouvindo. Fale o registro.');
      marcar(8000, () => { passos += 'm'; deNovo(); }); // ligou e ficou mudo
    };
    rec.onresult = (e) => {
      if (!vale()) return;
      ouvido = Array.from(e.results, (r) => r[0].transcript).join(' ').replace(/\s+/g, ' ');
      aviso(`Ouvindo: ${ouvido}`);
      marcar(parando ? 1200 : 15000, () => acabar()); // depois de Parar, não espera mais que isso
    };
    rec.onerror = (e) => { if (vale()) { falha = e.error; passos += `e(${e.error})`; marcar(400, () => deNovo(e.error)); } };
    rec.onend = () => {
      if (anterior === eu) anterior = null;
      avisarFechou();
      if (vale()) { passos += 'f'; if (ouvido || parando) acabar(); else marcar(400, () => deNovo(falha)); }
    };
    marcar(3000, () => { passos += 's'; deNovo(); }); // nem chegou a ligar
    try { rec.start(); } catch (e) { passos += `x(${e.name})`; if (anterior === eu) anterior = null; marcar(400, () => deNovo()); }
  }

  ligar();
  return (descartar) => {
    if (pronto) return;
    if (descartar) { pronto = true; clearTimeout(relogio); try { atual?.rec.abort(); } catch {} return; }
    parando = true;
    try { atual?.rec.stop(); } catch { acabar(); }
    marcar(3000, () => acabar());
  };
}
