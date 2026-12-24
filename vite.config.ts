import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
// `npm run build` -> dist/ for CrazyGames. `--mode single` -> one self-contained HTML file for previews.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', target: 'es2022', chunkSizeWarningLimit: 2000, assetsInlineLimit: mode === 'single' ? 1e8 : 0 },
}))
