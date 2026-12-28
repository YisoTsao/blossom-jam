import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
// `npm run build` -> dist/ for CrazyGames. `--mode single` -> one self-contained HTML file for previews.
// `--mode preview` -> the finished town to look around in; never part of the other two.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode !== 'production' ? [viteSingleFile()] : [],
  build: { outDir: { single: 'dist-single', preview: 'dist-preview' }[mode] ?? 'dist', target: 'es2022', chunkSizeWarningLimit: 2000, assetsInlineLimit: mode !== 'production' ? 1e8 : 0 },
}))
