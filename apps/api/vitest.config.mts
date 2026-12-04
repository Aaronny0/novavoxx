import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    projects: [
      { extends: true, test: { name: 'unit', include: ['src/**/*.spec.ts'], environment: 'node' } },
      { extends: true, test: { name: 'integration', include: ['test/**/*.e2e-spec.ts'], environment: 'node', globalSetup: ['test/setup-db.ts'], fileParallelism: false, testTimeout: 60_000, hookTimeout: 180_000 } },
    ],
  },
});
