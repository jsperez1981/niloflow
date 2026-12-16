// Gemini grátis, para comparar com o Gemma nas mesmas frases. A chave só existe como segredo GEMINI_KEY na Cloudflare.
const URL_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';

// Limite por minuto: diz quantos segundos esperar. Limite do dia: diz para parar.
export function limite(erro) {
  const d = Array.isArray(erro?.details) ? erro.details : [];
  const cotas = d.flatMap((x) => (Array.isArray(x.violations) ? x.violations : [])).map((v) => `${v.quotaId ?? ''} ${v.quotaMetric ?? ''}`).join(' ');
  const s = parseFloat(d.find((x) => x.retryDelay)?.retryDelay);
  if (/PerDay/i.test(cotas)) return { dia: true };
  return { esperar: Math.min(90, Math.max(5, Math.ceil(Number.isFinite(s) ? s : 60))) };
}

export async function gemini(m, sistema, frase, chave, buscar = fetch) {
  const chamar = async (config) => {
    const r = await buscar(`${URL_BASE}${m.id}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': chave },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: [{ role: 'user', parts: [{ text: frase }] }], generationConfig: { maxOutputTokens: 6000, ...config } }),
    });
    return { status: r.status, corpo: await r.json().catch(() => null) };
  };
  let r = await chamar({ temperature: 0, thinkingConfig: { thinkingLevel: m.pensar } });
  // Se o modelo não aceitar os ajustes finos, repete no padrão dele e avisa no resultado.
  let padrao = false;
  if (r.status === 400 && /temperature|thinking/i.test(r.corpo?.error?.message ?? '')) { padrao = true; r = await chamar({}); }
  if (r.status === 429) return { limite: limite(r.corpo?.error) };
  if (r.status !== 200) {
    const msg = r.status === 400 && /api key/i.test(r.corpo?.error?.message ?? '') ? 'A chave do Gemini não foi aceita' : `Gemini respondeu ${r.status}: ${String(r.corpo?.error?.message ?? '').slice(0, 200)}`;
    return { erro: msg, tentar: r.status >= 500 };
  }
  const partes = r.corpo?.candidates?.[0]?.content?.parts ?? [], u = r.corpo?.usageMetadata ?? {};
  return { texto: partes.filter((p) => !p.thought).map((p) => p.text ?? '').join(''), padrao, uso: { prompt_tokens: u.promptTokenCount ?? 0, completion_tokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) } };
}
