import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { devNotesPlugin } from './tools/devNotesPlugin.ts';
import { schoolModelPlugin } from './tools/schoolModelPlugin.ts';
export default defineConfig(({ mode }) => ({
  plugins: [schoolModelPlugin(), tailwindcss(), devNotesPlugin(), ...(mode === 'https' ? [basicSsl()] : [])],
  server: { port: 5175, strictPort: true, watch: { ignored: ['**/dev-notes/**', '**/layout-overrides.json*'] } },
  build: { chunkSizeWarningLimit: 900 },
}));
