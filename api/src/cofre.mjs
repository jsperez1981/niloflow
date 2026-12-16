// Criptografia da autorização e assinatura da sessão. A senha vem do cofre de segredos da Cloudflare.
const enc = new TextEncoder(), dec = new TextDecoder();
export const b64 = (u8) => btoa(String.fromCharCode(...new Uint8Array(u8))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const aleatorio = (n = 32) => b64(crypto.getRandomValues(new Uint8Array(n)));
export const sha256 = async (s) => b64(await crypto.subtle.digest('SHA-256', enc.encode(s)));

async function derivar(senha, uso, alg, usos) {
  if (!senha || senha.length < 32) throw new Error('CHAVE_COFRE ausente ou curta: use 32 caracteres ou mais');
  const base = await crypto.subtle.importKey('raw', enc.encode(senha), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('niloflow'), info: enc.encode(uso) }, base, alg, false, usos);
}

export async function fechar(senha, obj) {
  const k = await derivar(senha, 'cofre', { name: 'AES-GCM', length: 256 }, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `${b64(iv)}.${b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(obj))))}`;
}

export async function abrir(senha, texto) {
  const k = await derivar(senha, 'cofre', { name: 'AES-GCM', length: 256 }, ['decrypt']);
  const [iv, dados] = texto.split('.').map(unb64);
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, k, dados)));
}

const hmac = (senha, usos) => derivar(senha, 'sessao', { name: 'HMAC', hash: 'SHA-256', length: 256 }, usos);
export async function assinar(senha, obj) {
  const corpo = b64(enc.encode(JSON.stringify(obj)));
  return `${corpo}.${b64(await crypto.subtle.sign('HMAC', await hmac(senha, ['sign']), enc.encode(corpo)))}`;
}
export const resumo = async (senha, texto) => b64(await crypto.subtle.sign('HMAC', await hmac(senha, ['sign']), enc.encode(texto)));
export async function conferir(senha, texto) {
  const [corpo, ass] = (texto || '').split('.');
  if (!corpo || !ass) return null;
  try {
    if (!(await crypto.subtle.verify('HMAC', await hmac(senha, ['verify']), unb64(ass), enc.encode(corpo)))) return null;
    const obj = JSON.parse(dec.decode(unb64(corpo)));
    return obj.ate > Date.now() ? obj : null;
  } catch { return null; }
}
