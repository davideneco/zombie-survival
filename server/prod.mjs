// Serveur de production Node.js pour Render.com
// Sert le dossier dist/ (fichiers statiques Three.js) et héberge le relais WebSocket (/mp) sur le même port.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { attachMultiplayer } from './rooms.mjs';
import { handleAccountRequest, ensurePersistentAccountStorage } from './accounts.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(process.env.DIST_DIR || path.join(__dirname, '../dist'));

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
};

export function createProductionServer() {
  const server = http.createServer((req, res) => {
    try {
      // API comptes & progression hybride (/api/account/*)
      if (handleAccountRequest(req, res)) return;

      // Ignorer les requêtes non-GET/HEAD
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405);
        return res.end('Method Not Allowed');
      }

      // Nettoyage de l'URL
      let reqPath;
      try {
        reqPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      } catch {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Bad Request');
      }
      if (reqPath.includes('\0')) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Bad Request');
      }
      if (reqPath === '/' || reqPath === '') reqPath = '/index.html';

      let filePath = path.resolve(DIST_DIR, `.${reqPath}`);

      // Sécurité : éviter de sortir de DIST_DIR
      const relative = path.relative(DIST_DIR, filePath);
      if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Forbidden');
      }

      // Si le fichier n'existe pas, renvoie index.html (SPA fallback)
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const stat = fs.statSync(filePath);
      const headers = {
        'Content-Type': contentType,
        'Content-Length': stat.size,
      };

      // Cache long pour les assets hashés par Vite, no-cache pour index.html
      if (reqPath.startsWith('/assets/')) {
        headers['Cache-Control'] = 'public, max-age=31536000, immutable';
      } else {
        headers['Cache-Control'] = 'no-cache';
      }

      res.writeHead(200, headers);
      if (req.method === 'HEAD') return res.end();

      const stream = fs.createReadStream(filePath);
      stream.on('error', () => res.destroy());
      stream.pipe(res);
    } catch {
      if (res.headersSent) return res.end();
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error');
    }
  });

  // Attache le relais multijoueur sur /mp
  attachMultiplayer(server);
  return server;
}

async function start() {
  const databaseUrl = (process.env.DATABASE_URL || process.env.NEON_DATABASE_URL || '').trim();
  if (!databaseUrl && process.env.ALLOW_EPHEMERAL_ACCOUNTS !== '1') {
    console.error('[accounts] DATABASE_URL is required in production. Set ALLOW_EPHEMERAL_ACCOUNTS=1 only for disposable local testing.');
    process.exitCode = 1;
    return;
  }
  if (databaseUrl && !(await ensurePersistentAccountStorage())) {
    console.error('[accounts] Persistent account storage is unavailable; server not started.');
    process.exitCode = 1;
    return;
  }

  const server = createProductionServer();
  const PORT = parseInt(process.env.PORT || '3000', 10);
  const HOST = process.env.HOST || '0.0.0.0';
  server.listen(PORT, HOST, () => {
    console.log(`[Zombie Survival] Serveur démarré sur http://${HOST}:${PORT}`);
    console.log('[Zombie Survival] WebSocket relais actif sur /mp');
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  start().catch(() => {
    console.error('[accounts] Persistent account storage is unavailable; server not started.');
    process.exitCode = 1;
  });
}
