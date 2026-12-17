import {defineConfig, devices} from '@playwright/test';

const port = 3100;

// A phone's user agent makes flatpickr use the native picker.
const phone = {
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  viewport: {width: 390, height: 844},
  hasTouch: true
};

// Run one browser with `--project '*-firefox'`.
const browsers = [
  {name: 'chromium', desktop: 'Desktop Chrome', mobile: {...devices['Desktop Chrome'], ...phone, isMobile: true}},
  // Firefox has no mobile emulation, so its phone run only changes the user agent and size.
  {name: 'firefox', desktop: 'Desktop Firefox', mobile: {...devices['Desktop Firefox'], ...phone}},
  {name: 'webkit', desktop: 'Desktop Safari', mobile: devices['iPhone 15']}
];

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
  projects: browsers.flatMap(({name, desktop, mobile}) => [
    {name: `desktop-${name}`, testIgnore: /mobile\.spec\.ts$/, use: devices[desktop]},
    {name: `mobile-${name}`, testMatch: /mobile\.spec\.ts$/, use: mobile}
  ])
});
