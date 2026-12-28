import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** 计算 public/art 下全部美术素材的内容摘要（8 位 hex），用于自动刷新浏览器缓存 */
function computeArtVersion(): string {
  const artDir = path.resolve(__dirname, 'public/art');
  if (!fs.existsSync(artDir)) return 'dev';
  const entries = fs
    .readdirSync(artDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  if (entries.length === 0) return 'dev';
  const hash = crypto.createHash('sha256');
  for (const entry of entries) {
    hash.update(entry.name);
    hash.update(fs.readFileSync(path.join(artDir, entry.name)));
  }
  return hash.digest('hex').slice(0, 8);
}

const artVersion = computeArtVersion();

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'inject-art-version-html',
      transformIndexHtml(html) {
        return html.replace(/__ART_VER__/g, artVersion);
      },
    },
  ],
  define: {
    __ART_VER__: JSON.stringify(artVersion),
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:7860',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
