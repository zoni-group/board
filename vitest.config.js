import { mergeConfig, defineConfig } from 'vitest/config';
import viteConfig from './vite.config.js';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      include: ['test/unit/**/*.test.js', 'test/smoke/**/*.test.js'],
      environment: 'jsdom',
      // Node's own web storage hides jsdom's localStorage from the tests.
      execArgv: ['--no-experimental-webstorage'],
      testTimeout: 20000,
      environmentOptions: {
        jsdom: {
          url: 'https://board.zoni.edu/',
        },
      },
      setupFiles: ['./test/setup/test-env.js'],
      restoreMocks: true,
      clearMocks: true,
    },
  })
);
