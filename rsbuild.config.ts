import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

export default defineConfig({
  plugins: [pluginReact()],
  html: { title: 'AURORA | 运营管理平台' },
  server: { port: 4173 },
  output: { assetPrefix: './' },
});
