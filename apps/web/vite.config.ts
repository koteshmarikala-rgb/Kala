import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode singlefile` packs the demo into one HTML page that can be opened or shared anywhere.
export default defineConfig(({ mode }) => {
  const single = mode === 'singlefile';
  return {
    plugins: [react(), tailwindcss(), ...(single ? [viteSingleFile()] : [])],
    // Which version somebody was using when something broke.
    define: { 'import.meta.env.VITE_VERSION': JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA ?? (single ? 'demo' : 'local')).slice(0, 7)) },
    build: { outDir: single ? 'dist-demo' : 'dist', assetsInlineLimit: single ? 1e8 : 4096 },
  };
});
