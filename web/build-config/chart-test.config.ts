import { defineConfig, mergeRsbuildConfig } from '@rsbuild/core';
import config from './rsbuild.config';

export default defineConfig(
  mergeRsbuildConfig(config, {
    source: { entry: { index: './tests/fixtures/chart.tsx' } },
    dev: { hmr: false },
    output: { distPath: { root: 'dist-chart-test' }, cleanDistPath: true },
  }),
);
