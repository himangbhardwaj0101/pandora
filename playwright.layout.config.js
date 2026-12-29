// Window-size checks: every screen at the sizes between the photographed ones. `npm run test:layout`.
const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: 'test/layout',
  outputDir: 'test-results-layout',
  timeout: 90 * 1000,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : [['list']],
});
