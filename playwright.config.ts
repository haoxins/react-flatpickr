import {defineConfig} from '@playwright/test';

const port = 3100;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure'
  },
  webServer: {
    command: `npx vite --port ${port} --strictPort`,
    url: `http://localhost:${port}/e2e/app/index.html`,
    reuseExistingServer: !process.env.CI
  },
  projects: [
    {name: 'desktop', testIgnore: /mobile\.spec\.ts$/},
    {
      // Chromium with a phone's user agent, which makes flatpickr use the native picker.
      name: 'mobile',
      testMatch: /mobile\.spec\.ts$/,
      use: {
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        viewport: {width: 390, height: 844},
        hasTouch: true,
        isMobile: true
      }
    }
  ]
});
