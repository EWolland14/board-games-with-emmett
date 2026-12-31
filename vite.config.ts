import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Lightweight local proxy plugin built into Vite dev & preview servers.
 * Prevents browser CORS blocks when fetching BoardGameGeek XML API data,
 * publisher cover images, or remote image URLs to cache into IndexedDB.
 * (Full BGG & cover lookup workflows are wired in Phase 6; image URL proxying works immediately.)
 */
function localFetchProxy(): Plugin {
  const attachProxy = (middlewares: {
    use: (path: string, handler: (req: any, res: any) => Promise<void>) => void;
  }) => {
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
    name: 'emmett-local-proxy',
    configureServer(server) {
      attachProxy(server.middlewares);
    },
    configurePreviewServer(server) {
      attachProxy(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), localFetchProxy()],
  server: {
    port: 5173,
    open: false,
  },
});
