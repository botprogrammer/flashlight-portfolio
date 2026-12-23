import { defineConfig } from '@playwright/test';

const relay = 'http://localhost:8787';
const site = 'http://localhost:4173';
const noRelay = 'http://localhost:4174';

export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  expect: { timeout: 45_000 },
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: site,
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: [
    { command: 'npm run build -w apps/relay && npm start -w apps/relay', url: `${relay}/health`, env: { PORT: '8787', WEB_ORIGIN: site }, reuseExistingServer: true },
    { command: 'npx vite build apps/web --outDir dist-e2e && npx vite preview apps/web --outDir dist-e2e --port 4173 --strictPort', url: site, env: { VITE_RELAY_URL: relay }, reuseExistingServer: true },
    // The same site with no relay address at all.
    { command: 'npx vite build apps/web --mode artifact --outDir dist-preview && npx vite preview apps/web --mode artifact --outDir dist-preview --port 4174 --strictPort', url: noRelay, reuseExistingServer: true },
  ],
});
