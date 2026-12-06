// A test clock: Date starts at a fixed moment (PANDORA_TEST_NOW) and runs on
// from there, so dates the app shows ("Saved on 30 Nov 2026", "3 days ago",
// Trash countdowns) come out the same whatever day or hour the suite runs.
// performance.now() is untouched, so animations and timers behave normally.
// Only used in test mode: main.js applies it when PANDORA_TEST_HOME and PANDORA_TEST_NOW are set, and test/visual/app.js injects it into every window.
function freezeClock(fixedMs, g = globalThis) {
  const Real = g.Date;
  if (Real.__pdFrozen) return;
  const off = fixedMs - Real.now();
  class TestDate extends Real {
    constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); }
    static now() { return Real.now() + off; }
  }
  TestDate.__pdFrozen = true;
  g.Date = TestDate;
}
module.exports = { freezeClock, TEST_NOW: '2026-12-06T12:00:00.000Z' };
