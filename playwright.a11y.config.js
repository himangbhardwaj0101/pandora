// Accessibility checks: real Electron windows, axe-core rules (WCAG 2.1 AA),
// keyboard-only paths and reduced motion. `npm run test:a11y`.
const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: 'test/a11y',
  outputDir: 'test-results-a11y',
  timeout: 90 * 1000,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : [['list']],
});
