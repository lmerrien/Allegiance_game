// Client Allégeance (Svelte + Vite).
// - Les fichiers statiques existants (tuiles de carte, table.html, pieces.js, table-props.js, img/) restent dans public/
//   et sont copiés tels quels dans dist/.
// - En développement, /api est relayé vers le serveur Node local (npm start, port 8080 par défaut).
import { defineConfig } from 'vite';
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: here('.'),
  publicDir: here('../public'),
  plugins: [svelte({ preprocess: vitePreprocess() })],
  build: { outDir: here('../dist'), emptyOutDir: true, target: 'es2020' },
  server: {
    port: 5173,
    fs: { allow: [here('..')] },           // lib/pacts.json is shared with the server
    proxy: { '/api': 'http://localhost:' + (process.env.API_PORT || 8080) },
  },
});
