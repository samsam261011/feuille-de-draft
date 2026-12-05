import { defineConfig, type Plugin } from 'vite';
import { clientFromEnv, NotFoundError } from './src/collector/api';
import { lookupPlayer } from './worker/lookup';
import { summarize } from './worker/personal';
import season from './config/season.json';

// Dev only: serves /api/player/:tag like the Cloudflare Worker does in production.
const playerApi = (): Plugin => ({
  name: 'player-api',
  configureServer(server) {
    server.middlewares.use('/api/player/', async (req, res) => {
      res.setHeader('content-type', 'application/json');
      try {
        const tag = decodeURIComponent((req.url ?? '').replace(/^\//, ''));
        const { rows, ...info } = await lookupPlayer(tag, await clientFromEnv(), season);
        res.end(JSON.stringify({ ...info, personal: summarize(rows, season.seasonStart), tracked: false }));
      } catch (e) {
        res.statusCode = e instanceof NotFoundError ? 404 : 502;
        res.end(JSON.stringify({ error: e instanceof NotFoundError ? 'not_found' : 'upstream' }));
      }
    });
  },
});

export default defineConfig({ root: 'site', plugins: [playerApi()], server: { port: 5199 } });
