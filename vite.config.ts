import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs/promises';
import path from 'node:path';
// @ts-expect-error Shared ESM runtime module for local & Cloud Run social sync
import { handleSocialApi } from './socialStore.mjs';

const COVERS_DIR = path.resolve(process.cwd(), 'public/covers');
const GAMEPLAY_DIR = path.resolve(process.cwd(), 'public/gameplay');
const TABLE_PHOTOS_DIR = path.resolve(process.cwd(), 'public/table-photos');
const BACKDROPS_DIR = path.resolve(process.cwd(), 'public/backdrops');

function sanitizeGameId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

async function rebuildManifestFromDisk(
  dir: string,
  urlPrefix: string
): Promise<Record<string, string>> {
  await fs.mkdir(dir, { recursive: true });
  const files = await fs.readdir(dir);
  const manifest: Record<string, string> = {};
  for (const file of files) {
    const m = /^([a-zA-Z0-9_-]+)\.(webp|jpg|jpeg|png|gif|avif)$/i.exec(file);
    if (!m) continue;
    const stat = await fs.stat(path.join(dir, file));
    manifest[m[1]] = `${urlPrefix}/${file}?v=${Math.trunc(stat.mtimeMs)}`;
  }
  await fs.writeFile(
    path.join(dir, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf8'
  );
  return manifest;
}

function readRequestBody(req: any, maxBytes = 15 * 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Image payload too large (max 15MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const STATIC_MIME: Record<string, string> = {
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.json': 'application/json; charset=utf-8',
};

/**
 * Local Vite middleware providing:
 *  - `/api/proxy?url=...` for CORS-free BGG & remote cover downloads
 *  - `/api/covers`, `/api/gameplay`, `/api/table-photos` to persist images directly to `public/`
 *  - Direct disk serving for `/covers/*`, `/gameplay/*`, `/table-photos/*` so newly saved
 *    images load immediately even though `public/*` is excluded from Vite's reload watcher.
 */
function localShelfApi(): Plugin {
  const attachApi = (middlewares: {
    use: (path: string, handler: (req: any, res: any, next: () => void) => Promise<void>) => void;
  }) => {
    const registerImageApi = (route: string, dir: string, urlPrefix: string) => {
      // Serve files directly from disk so runtime-added images never hit Vite's SPA fallback
      middlewares.use(urlPrefix, async (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          next();
          return;
        }
        try {
          const reqUrl = new URL(req.url ?? '/', 'http://localhost');
          const safeName = path.basename(decodeURIComponent(reqUrl.pathname));
          if (!safeName || safeName === '/' || safeName === '.') {
            next();
            return;
          }
          const filePath = path.join(dir, safeName);
          const buf = await fs.readFile(filePath);
          const ext = path.extname(safeName).toLowerCase();
          res.statusCode = 200;
          res.setHeader('Content-Type', STATIC_MIME[ext] || 'application/octet-stream');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(req.method === 'HEAD' ? undefined : buf);
        } catch {
          next();
        }
      });

      middlewares.use(route, async (req, res, next) => {
        try {
          const reqUrl = new URL(req.url ?? '/', 'http://localhost');
          const slug = sanitizeGameId(reqUrl.pathname.replace(/^\/+/, ''));

          if (req.method === 'GET' && !slug) {
            const manifest = await rebuildManifestFromDisk(dir, urlPrefix);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Cache-Control', 'no-cache');
            res.end(JSON.stringify(manifest));
            return;
          }

          if (req.method === 'POST' && slug) {
            const rawBody = await readRequestBody(req);
            const body = JSON.parse(rawBody) as { dataUrl?: string };
            const dataUrl = body?.dataUrl || '';
            const match = /^data:image\/(webp|jpeg|jpg|png|gif|avif);base64,(.+)$/i.exec(dataUrl);
            if (!match) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Invalid base64 image dataUrl.' }));
              return;
            }

            const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
            const buf = Buffer.from(match[2], 'base64');
            const filename = `${slug}.${ext}`;

            await fs.mkdir(dir, { recursive: true });
            for (const oldExt of ['webp', 'jpg', 'png', 'gif', 'avif']) {
              if (oldExt !== ext) {
                await fs.unlink(path.join(dir, `${slug}.${oldExt}`)).catch(() => {});
              }
            }
            await fs.writeFile(path.join(dir, filename), buf);

            const manifest = await rebuildManifestFromDisk(dir, urlPrefix);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true, gameId: slug, url: manifest[slug] }));
            return;
          }

          if (req.method === 'DELETE' && slug) {
            for (const oldExt of ['webp', 'jpg', 'png', 'gif', 'avif']) {
              await fs.unlink(path.join(dir, `${slug}.${oldExt}`)).catch(() => {});
            }
            await rebuildManifestFromDisk(dir, urlPrefix);

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true }));
            return;
          }

          next();
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'Image save failed',
            })
          );
        }
      });
    };

    registerImageApi('/api/covers', COVERS_DIR, '/covers');
    registerImageApi('/api/gameplay', GAMEPLAY_DIR, '/gameplay');
    registerImageApi('/api/table-photos', TABLE_PHOTOS_DIR, '/table-photos');
    registerImageApi('/api/backdrops', BACKDROPS_DIR, '/backdrops');

    // Shared Social API (live accounts, friend requests, rankings, polls, chat)
    middlewares.use('/api/social', async (req, res) => {
      const reqUrl = new URL(req.url ?? '/', 'http://localhost');
      await handleSocialApi(req, res, reqUrl.pathname);
    });

    // CORS proxy for BGG & remote cover URLs
    middlewares.use('/api/proxy', async (req, res) => {
      try {
        const reqUrl = new URL(req.url ?? '', 'http://localhost');
        const target = reqUrl.searchParams.get('url');
        if (!target || !/^https?:\/\//i.test(target)) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Valid http(s) url parameter required.' }));
          return;
        }

        const upstream = await fetch(target, {
          headers: {
            'User-Agent': 'EmmettsBoardGameShelf/0.1 (Personal Collection Tracker)',
            Accept: req.headers['accept'] || '*/*',
          },
          redirect: 'follow',
        });

        res.statusCode = upstream.status;
        const contentType = upstream.headers.get('content-type');
        if (contentType) {
          res.setHeader('Content-Type', contentType);
        }
        res.setHeader('Cache-Control', 'public, max-age=3600');
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.end(buf);
      } catch (err) {
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            error: err instanceof Error ? err.message : 'Upstream fetch failed',
          })
        );
      }
    });
  };

  return {
    name: 'emmett-local-api',
    configureServer(server) {
      attachApi(server.middlewares);
    },
    configurePreviewServer(server) {
      attachApi(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), localShelfApi()],
  server: {
    port: 5173,
    open: false,
    watch: {
      // Saving uploaded images or social state should not trigger full-page reloads
      ignored: [
        '**/public/covers/**',
        '**/public/gameplay/**',
        '**/public/table-photos/**',
        '**/public/backdrops/**',
        '**/.social-data/**',
      ],
    },
  },
});
