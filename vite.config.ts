import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
// `bun run build` -> dist/ ordinary web. `--mode crazygames` -> dedicated SDK upload.
// `--mode single` -> one self-contained HTML file for previews.
// `--mode preview` -> the finished town to look around in; never part of the other two.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' || mode === 'preview' ? [viteSingleFile()] : [],
  build: { outDir: { single: 'dist-single', preview: 'dist-preview', crazygames: 'dist-crazygames' }[mode] ?? 'dist', target: 'es2022', chunkSizeWarningLimit: 2000, assetsInlineLimit: mode === 'single' || mode === 'preview' ? 1e8 : 0 },
}))
