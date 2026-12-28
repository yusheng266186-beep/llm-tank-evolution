import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { leagueApiPlugin } from './server/apiPlugin';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [
    react(),
    leagueApiPlugin(),
    {
      name: 'offline-sandbox',
      apply: 'build',
      enforce: 'post',
      generateBundle(_, bundle) {
        if (process.env.VITE_STATIC_PAGES === '1') return;
        const { base } = this.environment.config;
        // 保留标准站点，并额外输出一份可双击打开的离线沙盒。
        const page = bundle['index.html'];
        if (page.type !== 'asset') throw new Error('缺少沙盒入口页面');
        const html = String(page.source)
          .replace(/<script [^>]*src="([^"]+)"[^>]*><\/script>/g, (_, file) => {
            const script = bundle[file.slice(base.length)];
            if (script?.type !== 'chunk') throw new Error('缺少沙盒脚本');
            return `<script type="module">${script.code}</script>`;
          })
          .replace(/<link rel="stylesheet" [^>]*href="([^"]+)"[^>]*>/g, (_, file) => {
            const css = bundle[file.slice(base.length)];
            if (css?.type !== 'asset') throw new Error('缺少沙盒样式');
            return `<style>${css.source}</style>`;
          });
        this.emitFile({ type: 'asset', fileName: 'tank-sandbox.html', source: html });
      },
    },
  ],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
