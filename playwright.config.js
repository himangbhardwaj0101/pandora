// Visual tests: real Electron, real windows. See test/visual/visual.spec.js.
const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: 'test/visual',
  outputDir: 'test-results',
  // Approved pictures live per platform: CI (Windows) compares against win32/.
  snapshotPathTemplate: '{testDir}/__screenshots__/{platform}/{arg}{ext}',
  timeout: 90 * 1000,
  workers: 1, // one Pandora at a time: windows, focus and the tray are shared
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report' }], ['list']] : [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  expect: {
    // Font smoothing differs a hair between machines; layout bugs move whole blocks.
    toHaveScreenshot: { threshold: 0.2, maxDiffPixelRatio: 0.004 },
  },
});
