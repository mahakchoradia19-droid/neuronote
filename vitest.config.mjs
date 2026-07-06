import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Unit tests target pure logic modules; no DOM environment needed.
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
});
