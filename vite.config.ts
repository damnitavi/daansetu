import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { apiDevMiddleware } from './api/_lib/devMiddleware';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'daansetu-api-dev',
        configureServer(server) {
          // Local stand-in for the serverless functions so the LLM and cloud
          // speech paths can be exercised with `npm run dev`.
          server.middlewares.use('/api', apiDevMiddleware(env));
        },
      },
    ],
    build: { outDir: 'dist', sourcemap: false },
  };
});
