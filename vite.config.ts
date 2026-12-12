import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { HttpError, runDirector } from './server/gemini.ts';

// En desarrollo, /api/director funciona igual que la función de Cloudflare Pages.
function devApi(env: Record<string, string>): Plugin {
  return {
    name: 'reelia-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/director', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          return res.end();
        }
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        res.setHeader('content-type', 'application/json');
        try {
          const result = await runDirector(JSON.parse(Buffer.concat(chunks).toString('utf8')), env);
          res.end(JSON.stringify(result));
        } catch (e) {
          res.statusCode = e instanceof HttpError ? e.status : 500;
          res.end(JSON.stringify({ error: e instanceof Error ? e.message : 'Error inesperado' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), devApi(env)],
    test: { environment: 'node', include: ['src/**/*.test.ts'] },
  };
});
