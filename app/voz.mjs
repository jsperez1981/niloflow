// A fala só devolve texto. Quem salva é a pessoa, pelo botão. O áudio não é guardado.
const TECLADO = 'Use o microfone do teclado neste mesmo campo.';
const MOTIVOS = { 'not-allowed': 'O iPhone não liberou o microfone.', 'service-not-allowed': 'O reconhecimento de voz não está disponível agora.', network: 'O reconhecimento de voz precisou de internet.', 'no-speech': 'Não ouvi nada.' };

// aviso(texto) mostra o andamento; fim(texto) entrega o que foi ouvido. Devolve a função de parar, ou null.
export function ouvir(aviso, fim) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { aviso(`Este navegador não tem microfone no app. ${TECLADO}`); return null; }
  const rec = new SR();
  let ouvido = '', pronto = false, relogio;
  const esperar = (ms) => { clearTimeout(relogio); relogio = setTimeout(() => { acabar(); try { rec.abort(); } catch {} }, ms); };
  const acabar = (erro) => {
    if (pronto) return;
    pronto = true;
    clearTimeout(relogio);
    const texto = ouvido.trim();
    aviso(texto ? 'Confira o texto, corrija se precisar e toque em Salvar registro.' : `${MOTIVOS[erro] || 'Não consegui ouvir.'} ${TECLADO}`);
    fim(texto);
  };
  rec.lang = 'pt-BR';
  rec.interimResults = true;
  rec.onresult = (e) => { ouvido = Array.from(e.results, (r) => r[0].transcript).join(' ').replace(/\s+/g, ' '); if (!pronto) { aviso(`Ouvindo: ${ouvido}`); esperar(15000); } };
  rec.onerror = (e) => acabar(e.error);
  rec.onend = () => acabar();
  aviso('Ouvindo. Fale o registro.');
  esperar(15000);
  try { rec.start(); } catch (e) { acabar(e.name); return null; }
  return () => { try { rec.stop(); } catch { acabar(); } esperar(4000); };
}
