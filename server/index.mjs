import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPersistenceStore } from './persistenceStore.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = normalize(join(__dirname, '..'));
const distDir = join(repoRoot, 'dist');
const dataDir = process.env.EMC_DATA_DIR ?? join(repoRoot, '.data');
const dbPath = join(dataDir, 'eve-mining-calculator.sqlite');
const host = process.env.HOST ?? '0.0.0.0';
const port = Number(process.env.PORT ?? 5173);

mkdirSync(dataDir, { recursive: true });
const store = createPersistenceStore(dbPath);

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function sendText(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(message);
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

function resolveStaticFile(urlPath) {
  const relativePath = urlPath === '/' ? '/index.html' : urlPath;
  const candidate = normalize(join(distDir, relativePath));
  if (!candidate.startsWith(distDir)) return null;
  if (existsSync(candidate) && !candidate.endsWith('/')) return candidate;
  return join(distDir, 'index.html');
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

    if (url.pathname === '/api/state' && req.method === 'GET') {
      return sendJson(res, 200, store.getState());
    }
    if (url.pathname === '/api/state' && req.method === 'PUT') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, store.putState(body));
    }
    if (url.pathname === '/api/export/profiles' && req.method === 'GET') {
      return sendJson(res, 200, store.exportProfiles());
    }
    if (url.pathname === '/api/import/profiles' && req.method === 'POST') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, store.importProfiles(body));
    }
    if (url.pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'Not found' });
    }

    if (!existsSync(distDir)) {
      return sendText(res, 503, 'Frontend build not found. Run npm run build first.');
    }

    const filePath = resolveStaticFile(url.pathname);
    if (!filePath || !existsSync(filePath)) {
      return sendText(res, 404, 'Not found');
    }

    const ext = extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
    res.end(readFileSync(filePath));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    sendJson(res, 500, { error: message });
  }
});

server.listen(port, host, () => {
  console.log(`eve-mining-calculator server listening on http://${host}:${port}`);
  console.log(`DB: ${dbPath}`);
});
