// Local server: node tools/serve.mjs [port]
// worlds.json is built fresh on each request, and the public address is swapped for this
// one, so the lobby, kit and starter all talk to each other on your machine.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.argv[2]) || 4940;
const { home: HOME } = JSON.parse(await readFile(join(ROOT, 'omnia.config.json'), 'utf8'));
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.md': 'text/plain', '.woff2': 'font/woff2',
};

http.createServer(async (req, res) => {
  const local = `http://${req.headers.host}/`;
  const send = (code, type, body) => res.writeHead(code, {
    'content-type': type + (/^(text|application)/.test(type) ? '; charset=utf-8' : ''),
    'access-control-allow-origin': '*', 'cache-control': 'no-store',
  }).end(body);
  try {
    let path = decodeURIComponent(new URL(req.url, local).pathname);
    if (path === '/worlds.json') {
      const { problems, data } = await build();
      for (const p of problems) console.error(p);
      return send(200, 'application/json', JSON.stringify(data).replaceAll(HOME, local));
    }
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep) || /[\\/]\.git[\\/]/.test(file)) return send(403, 'text/plain', 'No');
    let body = await readFile(file);
    const type = TYPES[extname(file)] || 'application/octet-stream';
    if (path.startsWith('/starter/') && /html|javascript/.test(type)) body = body.toString().replaceAll(HOME, local);
    send(200, type, body);
  } catch (err) {
    if (err.code === 'EISDIR') return res.writeHead(302, { location: req.url.replace(/([?#]|$)/, '/$1') }).end();
    send(err.code === 'ENOENT' ? 404 : 500, 'text/plain', err.code === 'ENOENT' ? 'Not found' : String(err));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Omnia is running at http://localhost:${PORT}/`));
