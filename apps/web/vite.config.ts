import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode singlefile` packs the demo into one HTML page that can be opened or shared anywhere.
export default defineConfig(({ mode }) => {
  const single = mode === 'singlefile';
  return {
    plugins: [react(), tailwindcss(), ...(single ? [viteSingleFile()] : [])],
    build: { outDir: single ? 'dist-demo' : 'dist', assetsInlineLimit: single ? 1e8 : 4096 },
  };
});
