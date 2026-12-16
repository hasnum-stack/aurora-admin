import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

export default defineConfig({
  plugins: [pluginReact()],
  source: { entry: { index: './src/main.tsx' } },
  html: {
    title: 'AURORA | 运营管理平台',
    tags: [{ tag: 'meta', attrs: { name: 'theme-color', content: '#f4f7fc' } }],
  },
  server: { port: 4173, proxy: { '/api': 'http://127.0.0.1:8090' } },
  output: { assetPrefix: './' },
});
