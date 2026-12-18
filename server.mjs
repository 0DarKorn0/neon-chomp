// NEON CHOMP — zero-dependency static file server.
// Usage: node server.mjs            (http://localhost:4173, tylko ten komputer)
//        node server.mjs --lan      (http://<IP-komputera>:4173, telefon / LAN)
//        node server.mjs --port 8080 --lan
//        PORT=8080 HOST=0.0.0.0 node server.mjs
import http from 'node:http';
import os from 'node:os';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

const MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
});

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(body);
}

function resolveRequestPath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  // Reject any explicit parent-directory segment outright, regardless of URL
  // normalization performed by the caller.
  if (decoded.replace(/\\/g, '/').split('/').includes('..')) return null;

  // Normalize separators and strip leading slashes, then resolve inside ROOT.
  const relative = decoded.replace(/\\/g, '/').replace(/^\/+/, '');
  const absolute = path.resolve(ROOT, relative || 'index.html');
  const rootWithSep = ROOT.endsWith(path.sep) ? ROOT : ROOT + path.sep;
  if (absolute !== ROOT && !absolute.startsWith(rootWithSep)) return null;
  return absolute;
}

export function createStaticServer() {
  return http.createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      send(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
      return;
    }

    let pathname;
    try {
      pathname = new URL(req.url, 'http://localhost').pathname;
    } catch {
      send(res, 400, 'Bad Request');
      return;
    }

    const filePath = resolveRequestPath(pathname);
    if (!filePath) {
      send(res, 403, 'Forbidden');
      return;
    }

    let info;
    try {
      info = await stat(filePath);
      if (info.isDirectory()) {
        const indexPath = path.join(filePath, 'index.html');
        info = await stat(indexPath);
        return serveFile(req, res, indexPath, info);
      }
    } catch {
      send(res, 404, 'Not Found');
      return;
    }

    serveFile(req, res, filePath, info);
  });
}

function serveFile(req, res, filePath, info) {
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const isAsset = ext === '.woff2' || ext === '.woff' || ext === '.svg' || ext === '.png';
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': info.size,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': isAsset ? 'public, max-age=3600' : 'no-cache',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Internal Server Error');
  });
  stream.pipe(res);
}

/** Parse CLI flags (`--lan`, `--port N`, `--host IP`) with PORT/HOST env fallback. */
export function parseCliArgs(argv = [], env = {}) {
  let host = env.HOST ? String(env.HOST) : '127.0.0.1';
  let port = Number(env.PORT) || 4173;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--lan') host = '0.0.0.0';
    else if (arg === '--host' && argv[i + 1]) host = argv[++i];
    else if (arg.startsWith('--host=')) host = arg.slice('--host='.length);
    else if (arg === '--port' && argv[i + 1]) port = Number(argv[++i]) || port;
    else if (arg.startsWith('--port=')) port = Number(arg.slice('--port='.length)) || port;
  }
  return { host, port };
}

/** IPv4 addresses other devices on the same network can use to reach this server. */
export function lanUrls(port, interfaces = os.networkInterfaces()) {
  const urls = [];
  for (const entries of Object.values(interfaces || {})) {
    for (const info of entries || []) {
      const isV4 = info.family === 'IPv4' || info.family === 4;
      if (!isV4 || info.internal) continue;
      if (!info.address || info.address.startsWith('169.254.')) continue;
      urls.push(`http://${info.address}:${port}`);
    }
  }
  return [...new Set(urls)];
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const { host, port } = parseCliArgs(process.argv.slice(2), process.env);
  const shared = host === '0.0.0.0' || host === '::';
  const server = createStaticServer();

  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      console.error(`Port ${port} jest już zajęty. Uruchom z innym portem, np. --port ${port + 1}`);
    } else {
      console.error('Nie udało się uruchomić serwera:', err);
    }
    process.exit(1);
  });

  server.listen(port, host, () => {
    console.log(`NEON CHOMP działa pod adresem http://localhost:${port}`);
    if (shared) {
      const urls = lanUrls(port);
      if (urls.length) {
        console.log('Telefon / inny komputer w tej samej sieci Wi-Fi — otwórz:');
        for (const url of urls) console.log(`  ${url}`);
        console.log('Jeśli urządzenie nie może się połączyć, zezwól Node.js w zaporze (sieć prywatna).');
      } else {
        console.log('Nie wykryto adresu sieci lokalnej — sprawdź połączenie Wi-Fi / Ethernet.');
      }
    } else {
      console.log('Tryb lokalny (tylko ten komputer). Dla telefonu / LAN: npm run lan');
    }
    console.log('Zatrzymaj serwer: Ctrl+C');
  });
}
