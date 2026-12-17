import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests/coach',
  outputDir: './test-results/coach',
  timeout: 45000,
  use: { baseURL: 'http://127.0.0.1:5182', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 1000 } } },
    {
      name: 'mobile-reduced-motion',
      use: { viewport: { width: 390, height: 1000 }, reducedMotion: 'reduce' }
    }
  ],
  webServer: {
    command: 'pnpm --dir coach-web dev',
    url: 'http://127.0.0.1:5182',
    reuseExistingServer: !process.env.CI,
    timeout: 60000
  }
})
