import { defineConfig } from 'vitest/config'

/** Runs against a real PostGIS container, so it stays out of `bun run test` and needs Docker. */
export default defineConfig({
  test: {
    include: ['server/**/*.parity.test.ts'],
    environment: 'node',
    hookTimeout: 180_000,
    testTimeout: 30_000,
  },
})
