import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // The API's port, from the shell or the root .env, so both apps agree on it.
  const { PORT } = loadEnv(mode, '../..', 'PORT');

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      // Same origin in development as on the Sprite, so the session cookie works.
      proxy: { '/api': `http://localhost:${PORT || 3000}` },
    },
  };
});
