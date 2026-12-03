// Serve this repository's dashboard/ and a data.js built from the sealed snapshot on a local port,
// so the three screenshots can be captured in a browser. Node 22, standard library only.
//
//   node serve.js --input /input/snapshot.json --port 8123
//
// It writes out/serve-data.js (the board the dashboard reads) and serves dashboard/ plus the top of
// the board at http://127.0.0.1:<port>/. Ctrl-C to stop.

import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRadar, dataScript, parseSnapshot } from './lib/model.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

function arg(name, fallback) {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1];
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
const port = Number(arg('port', '8123'));

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { radar } = buildRadar(snapshot);

// The dashboard reads data.js from its own directory, so stage it there for serving.
const serveData = dataScript(radar);
mkdirSync(join(here, 'dashboard'), { recursive: true });
writeFileSync(join(here, 'dashboard', 'data.js'), serveData);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
};

const server = createServer((req, res) => {
  let path = (req.url || '/').split('?')[0];
  if (path === '/' || path === '') path = '/index.html';
  const file = join(here, 'dashboard', path);
  try {
    const bytes = readFileSync(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(bytes);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('not found');
  }
});

server.listen(port, '127.0.0.1', () => {
  process.stdout.write(`token radar: serving dashboard/ on http://127.0.0.1:${port}/ (Ctrl-C to stop)\n`);
  process.stdout.write(`token radar: ${radar.early_size} early rows ranked, ${radar.live_size} live set aside\n`);
});
