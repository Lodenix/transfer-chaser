import { join } from 'node:path';
import express, { type Router } from 'express';
import { sendError } from './errors.js';

/**
 * Serves the built web app (`apps/web/dist`) from the same origin as the API, so the
 * session cookie works on the Sprite. Vite puts a content hash in every file under
 * `assets/`, so those can be cached for good; `index.html` must always be fetched again.
 */
export function createWebRouter(webDir: string): Router {
  const router = express.Router();

  router.use(
    '/assets',
    express.static(join(webDir, 'assets'), { immutable: true, maxAge: '365d' }),
    // An old page asking for a file from an earlier build: a 404, never the page itself.
    (_req, res) => sendError(res, 'not_found', 'That file is not part of this version of Chaser.'),
  );
  router.use(express.static(webDir, { index: false, maxAge: 0 }));

  // The app routes with `#/...`, but send the page for any other GET too, so a reload never 404s.
  router.get('/{*rest}', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/webhook/')) return next();
    res.set('Cache-Control', 'no-cache');
    res.sendFile('index.html', { root: webDir });
  });

  return router;
}
