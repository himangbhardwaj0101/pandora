// Animations, filmed and measured. `npm run test:motion`.
const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: 'test/motion',
  outputDir: 'test-results-motion',
  timeout: 90 * 1000,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : [['list']],
});
