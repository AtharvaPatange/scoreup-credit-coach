// Runs the API locally. With `npm start` it also serves the built app, using the
// same security headers as production (read from vercel.json).
import { existsSync, readFileSync } from 'node:fs';
import express from 'express';
import { app } from './app.js';
import { migrate } from './migrate.js';

const root = new URL('../', import.meta.url);
const server = express();
if (process.argv.includes('--serve-app') && existsSync(new URL('dist/index.html', root))) {
  const { headers } = JSON.parse(readFileSync(new URL('vercel.json', root)))
    .headers.reduce((all, h) => ({ headers: [...all.headers, ...h.headers] }), { headers: [] });
  server.use((_req, res, next) => {
    for (const h of headers) if (h.key !== 'Strict-Transport-Security') res.set(h.key, h.value);
    next();
  });
  server.use(express.static(new URL('dist', root).pathname.replace(/^\/(\w:)/, '$1')));
}
server.use(app);

await migrate();
const port = Number(process.env.PORT) || 8787;
server.listen(port, () => console.log(`ScoreUp API on http://localhost:${port}`));
