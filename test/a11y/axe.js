// Runs axe-core (the accessibility rules engine) inside a Pandora window and
// returns its violations in a short, readable form.
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

// WCAG 2.1 A and AA, plus axe's best-practice rules that matter in an app.
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];
// Rules for web pages that don't apply to a desktop app's windows.
const OFF = {
  'landmark-one-main': { enabled: false },   // dialogs-only windows (widget, splash) have no main
  'page-has-heading-one': { enabled: false }, // the widget and menus aren't documents
  region: { enabled: false },                 // floating windows aren't page regions
};

async function runAxe(page) {
  await page.evaluate((src) => { if (!window.axe) (0, eval)(src); }, AXE);
  // The focus guards are empty stops around an open popup that send Tab back into it: meant to be hidden and focusable.
  const res = await page.evaluate(async ({ TAGS, OFF }) => {
    const r = await window.axe.run({ include: [document], exclude: [['[data-base-ui-focus-guard]']] }, { runOnly: { type: 'tag', values: TAGS }, rules: OFF, resultTypes: ['violations'] });
    return r.violations.map((v) => ({
      id: v.id, impact: v.impact, help: v.help,
      nodes: v.nodes.slice(0, 8).map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 160), why: (n.any[0] || n.all[0] || n.none[0] || {}).message })),
      count: v.nodes.length,
    }));
  }, { TAGS, OFF });
  return res;
}

module.exports = { runAxe };
