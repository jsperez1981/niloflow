// Junta em public/ os arquivos do app, que ficam na raiz do repositório. Roda sozinho antes de publicar.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
const raiz = new URL('../', import.meta.url), sai = new URL('./public/', import.meta.url);
rmSync(sai, { recursive: true, force: true });
mkdirSync(sai);
for (const f of ['index.html', 'estilo.css', 'sw.js', 'manifest.webmanifest', 'app', 'fontes', 'icones']) cpSync(new URL(f, raiz), new URL(f, sai), { recursive: true });
writeFileSync(new URL('_headers', sai), `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  X-Robots-Tag: noindex
  Cache-Control: no-cache
`);
