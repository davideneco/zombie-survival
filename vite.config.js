import { execSync } from 'child_process';
import { readFileSync } from 'fs';
import { attachMultiplayer } from './server/rooms.mjs';
import { handleAccountRequest } from './server/accounts.mjs';

// Version affichée en jeu : numéro du package + commit git + date du build.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));
let commit = 'local';
try { commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch {}
const GAME_VERSION = `v${pkg.version} · ${commit} · ${new Date().toISOString().slice(0, 10)}`;

// Le relais multijoueur (WebSocket /mp) et l'API comptes (/api/account/*) tournent sur le même port que le jeu.
const accountMw = (req, res, next) => { if (!handleAccountRequest(req, res)) next(); };
const multiplayer = () => ({
  name: 'zombie-multiplayer',
  configureServer(server) { server.middlewares.use(accountMw); attachMultiplayer(server.httpServer); },
  configurePreviewServer(server) { server.middlewares.use(accountMw); attachMultiplayer(server.httpServer); },
});

export default {
  define: { __GAME_VERSION__: JSON.stringify(GAME_VERSION) },
  build: {
    target: 'esnext',
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/src/webgpu/')) return 'webgpu-engine';
          if (id.includes('node_modules/three/examples/jsm/tsl/')) return 'three-tsl';
          if (id.includes('node_modules/three/examples/')) return 'three-addons';
          if (id.includes('three.webgpu') || id.includes('three.tsl')) return 'three-webgpu';
          if (id.includes('node_modules/three/')) return 'three-core';
          if (id.includes('node_modules/')) return 'vendor';
          if (id.includes('/src/vehicle')) return 'vehicles';
          if (
            id.includes('/src/cath/') ||
            id.includes('/src/gare/') ||
            id.includes('/src/district/') ||
            id.includes('/src/train') ||
            id.includes('/src/ride') ||
            id.includes('/src/tram') ||
            id.includes('/src/transfer')
          ) return 'world-systems';
        },
      },
    },
  },
  esbuild: { target: "esnext" },
  optimizeDeps: { esbuildOptions: { target: "esnext" } },
  plugins: [multiplayer()],
};
