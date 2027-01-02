/**
 * Lightweight zero-dependency production server for Google Cloud Run.
 * - Serves the built Vite SPA from ./dist
 * - Serves & persists /api/covers (saving to dist/covers for the running container)
 * - Handles /api/health and /api/proxy (for BGG XML API & cover image fetching)
 * - Listens on 0.0.0.0:$PORT (defaults to 8080 for Cloud Run)
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleSocialApi } from './socialStore.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const COVERS_DIR = path.join(DIST_DIR, 'covers');
const GAMEPLAY_DIR = path.join(DIST_DIR, 'gameplay');
const TABLE_PHOTOS_DIR = path.join(DIST_DIR, 'table-photos');
const PORT = Number(process.env.PORT) || 8080;
const HOST = '0.0.0.0';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function sanitizeGameId(raw) {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

async function rebuildManifestFromDisk(dir, urlPrefix) {
  await fs.mkdir(dir, { recursive: true });
  const files = await fs.readdir(dir);
  const manifest = {};
  for (const file of files) {
    const m = /^([a-zA-Z0-9_-]+)\.(webp|jpg|jpeg|png|gif|avif)$/i.exec(file);
    if (!m) continue;
    const stat = await fs.stat(path.join(dir, file));
    manifest[m[1]] = `${urlPrefix}/${file}?v=${Math.trunc(stat.mtimeMs)}`;
  }
  await fs.writeFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  return manifest;
}

function readRequestBody(req, maxBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function handleImageStoreApi(req, res, parsedUrl, routePrefix, dir, urlPrefix) {
  try {
    const slug = sanitizeGameId(parsedUrl.pathname.replace(new RegExp(`^${routePrefix}/?`), ''));

    if (req.method === 'GET' && !slug) {
      const manifest = await rebuildManifestFromDisk(dir, urlPrefix);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
      res.end(JSON.stringify(manifest));
      return;
    }

    if (req.method === 'POST' && slug) {
      const rawBody = await readRequestBody(req);
      const body = JSON.parse(rawBody);
      const match = /^data:image\/(webp|jpeg|jpg|png|gif|avif);base64,(.+)$/i.exec(
        body?.dataUrl || ''
      );
      if (!match) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid image dataUrl.' }));
        return;
      }

      const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
      const filename = `${slug}.${ext}`;
      await fs.mkdir(dir, { recursive: true });
      for (const oldExt of ['webp', 'jpg', 'png', 'gif', 'avif']) {
        if (oldExt !== ext) {
          await fs.unlink(path.join(dir, `${slug}.${oldExt}`)).catch(() => {});
        }
      }
      await fs.writeFile(path.join(dir, filename), Buffer.from(match[2], 'base64'));

      const manifest = await rebuildManifestFromDisk(dir, urlPrefix);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, gameId: slug, url: manifest[slug] }));
      return;
    }

    if (req.method === 'DELETE' && slug) {
      for (const oldExt of ['webp', 'jpg', 'png', 'gif', 'avif']) {
        await fs.unlink(path.join(dir, `${slug}.${oldExt}`)).catch(() => {});
      }
      await rebuildManifestFromDisk(dir, urlPrefix);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Image error' }));
  }
}

function isBlockedHost(hostname) {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal'
  ) {
    return true;
  }
  if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) {
    return true;
  }
  return false;
}

async function handleProxy(req, res, parsedUrl) {
  try {
    const target = parsedUrl.searchParams.get('url');
    if (!target || !/^https?:\/\//i.test(target)) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Valid http(s) url parameter required.' }));
      return;
    }

    const targetUrl = new URL(target);
    if (isBlockedHost(targetUrl.hostname)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Blocked target host.' }));
      return;
    }

    const upstream = await fetch(targetUrl.toString(), {
      headers: {
        'User-Agent': 'EmmettsBoardGameShelf/1.0 (Personal Collection Tracker)',
        Accept: req.headers['accept'] || '*/*',
      },
      redirect: 'follow',
    });

    const headers = { 'Cache-Control': 'public, max-age=3600' };
    const ct = upstream.headers.get('content-type');
    if (ct) headers['Content-Type'] = ct;

    res.writeHead(upstream.status, headers);
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.end(buf);
  } catch (err) {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Upstream fetch failed',
      })
    );
  }
}

function buildClientConfigScript() {
  const cfg = {
    firebaseApiKey: process.env.VITE_FIREBASE_API_KEY || '',
    firebaseAuthDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    firebaseProjectId: process.env.VITE_FIREBASE_PROJECT_ID || '',
    firebaseStorageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    firebaseMessagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    firebaseAppId: process.env.VITE_FIREBASE_APP_ID || '',
    firestoreDatabaseId: process.env.VITE_FIRESTORE_DATABASE_ID || 'emmettboardgames-db',
    ownerEmail: process.env.VITE_OWNER_EMAIL || 'emmettwolland@gmail.com',
  };
  const safeJson = JSON.stringify(cfg).replace(/</g, '\\u003c');
  return `<script>window.__SHELF_CONFIG__=${safeJson};</script>`;
}

async function serveIndexHtml(res) {
  try {
    const rawHtml = await fs.readFile(path.join(DIST_DIR, 'index.html'), 'utf8');
    const injected = rawHtml.replace('</head>', `  ${buildClientConfigScript()}\n  </head>`);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache',
    });
    res.end(injected);
  } catch {
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('Build output missing. Run `npm run build` first.');
  }
}

async function serveStatic(res, reqPath) {
  const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);

  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
    if (path.basename(filePath) === 'index.html') {
      await serveIndexHtml(res);
      return;
    }
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    const isHashedAsset = safePath.startsWith('/assets/');
    const cacheControl = isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache';
    res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': cacheControl });
    res.end(content);
  } catch {
    await serveIndexHtml(res);
  }
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (parsedUrl.pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (parsedUrl.pathname === '/api/covers' || parsedUrl.pathname.startsWith('/api/covers/')) {
    await handleImageStoreApi(req, res, parsedUrl, '/api/covers', COVERS_DIR, '/covers');
    return;
  }

  if (parsedUrl.pathname === '/api/gameplay' || parsedUrl.pathname.startsWith('/api/gameplay/')) {
    await handleImageStoreApi(req, res, parsedUrl, '/api/gameplay', GAMEPLAY_DIR, '/gameplay');
    return;
  }

  if (
    parsedUrl.pathname === '/api/table-photos' ||
    parsedUrl.pathname.startsWith('/api/table-photos/')
  ) {
    await handleImageStoreApi(
      req,
      res,
      parsedUrl,
      '/api/table-photos',
      TABLE_PHOTOS_DIR,
      '/table-photos'
    );
    return;
  }

  if (parsedUrl.pathname === '/api/social' || parsedUrl.pathname.startsWith('/api/social/')) {
    const subPath = parsedUrl.pathname.replace(/^\/api\/social/, '');
    await handleSocialApi(req, res, subPath);
    return;
  }

  if (parsedUrl.pathname === '/api/proxy') {
    await handleProxy(req, res, parsedUrl);
    return;
  }

  await serveStatic(res, parsedUrl.pathname);
});

server.listen(PORT, HOST, () => {
  console.log(`Emmett's Board Game Shelf listening on http://${HOST}:${PORT}`);
});

const shutdown = () => {
  server.close(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
