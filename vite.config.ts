import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs/promises';
import path from 'node:path';

const COVERS_DIR = path.resolve(process.cwd(), 'public/covers');
const MANIFEST_PATH = path.join(COVERS_DIR, 'manifest.json');

function sanitizeGameId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

async function readManifest(): Promise<Record<string, string>> {
  try {
    const raw = await fs.readFile(MANIFEST_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function writeManifest(manifest: Record<string, string>): Promise<void> {
  await fs.mkdir(COVERS_DIR, { recursive: true });
  await fs.writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');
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

/**
 * Local Vite middleware providing:
 *  - `/api/proxy?url=...` for CORS-free BGG & remote cover downloads
 *  - `/api/covers` & `/api/covers/:gameId` to persist uploaded covers directly to `public/covers/`
 *    so covers survive reloads, browser switches, and Cloud Run deploys!
 */
function localShelfApi(): Plugin {
  const attachApi = (middlewares: {
    use: (path: string, handler: (req: any, res: any, next: () => void) => Promise<void>) => void;
  }) => {
    // Persistent cover storage API
    middlewares.use('/api/covers', async (req, res, next) => {
      try {
        const reqUrl = new URL(req.url ?? '/', 'http://localhost');
        const slug = sanitizeGameId(reqUrl.pathname.replace(/^\/+/, ''));

        if (req.method === 'GET' && !slug) {
          const manifest = await readManifest();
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

          await fs.mkdir(COVERS_DIR, { recursive: true });
          // Remove any previous extension for this gameId
          for (const oldExt of ['webp', 'jpg', 'png', 'gif', 'avif']) {
            if (oldExt !== ext) {
              await fs.unlink(path.join(COVERS_DIR, `${slug}.${oldExt}`)).catch(() => {});
            }
          }
          await fs.writeFile(path.join(COVERS_DIR, filename), buf);

          const url = `/covers/${filename}?v=${Date.now()}`;
          const manifest = await readManifest();
          manifest[slug] = url;
          await writeManifest(manifest);

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true, gameId: slug, url }));
          return;
        }

        if (req.method === 'DELETE' && slug) {
          for (const oldExt of ['webp', 'jpg', 'png', 'gif', 'avif']) {
            await fs.unlink(path.join(COVERS_DIR, `${slug}.${oldExt}`)).catch(() => {});
          }
          const manifest = await readManifest();
          delete manifest[slug];
          await writeManifest(manifest);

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
            error: err instanceof Error ? err.message : 'Cover save failed',
          })
        );
      }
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
      // Saving uploaded covers to public/covers/ should not trigger full-page reloads
      ignored: ['**/public/covers/**'],
    },
  },
});
