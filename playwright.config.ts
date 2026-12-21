import { defineConfig, devices } from '@playwright/test'
import { defineBddConfig } from 'playwright-bdd'

const testDir = defineBddConfig({
  features: 'features/*.feature',
  steps: 'features/steps/*.ts',
})

const localUrl = 'http://localhost:5173/db-coverage-planner/'
const baseURL = process.env.BASE_URL ?? localUrl
const command = process.env.CI
  ? 'bun run build && bun run preview -- --port 5173 --strictPort'
  : 'bun run dev -- --port 5173 --strictPort'

export default defineConfig({
  testDir,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  // software WebGL in parallel workers makes DOM updates slower than the 5 s default
  expect: { timeout: 15_000 },
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
        },
      },
    },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command,
        url: localUrl,
        env: { BASE_PATH: '/db-coverage-planner/' },
        reuseExistingServer: !process.env.CI,
      },
})
