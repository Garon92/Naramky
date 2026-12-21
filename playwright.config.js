// Clicks through the app the way it gets published, on a phone and on a computer.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4180;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  timeout: 60_000, // a computer busy with something else takes its time
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: 4,
  reporter: CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}/dist/`,
    locale: 'cs-CZ',
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
  },
  webServer: {
    command: `node tools/build.mjs && python3 -m http.server ${PORT} --bind 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/dist/`,
    stderr: 'ignore',
  },
  projects: [
    { name: 'phone', use: devices['iPhone SE (3rd gen)'] },
    {
      name: 'computer',
      // The browser people have, and WebGL in software where the machine has no graphics card.
      use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1280, height: 800 }, launchOptions: { args: ['--enable-unsafe-swiftshader'] } },
    },
  ],
});
