import { defineConfig, mergeRsbuildConfig } from '@rsbuild/core';
import config from './rsbuild.config';

// An offline file:// preview cannot fetch lazy chunks or styles from the network.
export default defineConfig(
  mergeRsbuildConfig(config, {
    // Inline scripts ignore defer; execute only after the mount point exists.
    html: { inject: 'body', scriptLoading: 'blocking' },
    output: { inlineScripts: true, inlineStyles: true, distPath: { root: 'dist-offline' } },
    tools: { rspack: { module: { parser: { javascript: { dynamicImportMode: 'eager' } } } } },
  }),
);
