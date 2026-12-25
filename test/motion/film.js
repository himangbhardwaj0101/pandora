// Films one animation frame by frame, and measures it.
//
// The page's own clock is slowed down (every timer, frame and animation), so
// that even a computer without a graphics card, like GitHub's, gets a picture
// every 10-20 ms of Pandora's time. All times here are in Pandora's time.
// What isn't slowed is the work itself, so on a busy computer things look late:
// run at most two of these side by side, and look twice before calling it slow.
const SLOW = 8;

// In the page, before anything else runs: a clock that can be slowed, and a recorder.
function clock() {
  const now = performance.now.bind(performance), raf = requestAnimationFrame.bind(window), set = setTimeout.bind(window), every = setInterval.bind(window);
  let k = 1, real = now(), base = real;
  const at = () => base + (now() - real) / k;
  performance.now = at;
  window.requestAnimationFrame = (f) => raf(() => f(at()));
  window.setTimeout = (f, t = 0, ...a) => set(f, t * k, ...a);
  window.setInterval = (f, t = 0, ...a) => every(f, t * k, ...a);
  const M = window.__motion = { slow(n) { base = at(); real = now(); k = n; }, at };
  const box = (el) => (el?.tagName ? `${el.tagName.toLowerCase()}${el.getAttribute('aria-label') ? `[${el.getAttribute('aria-label').slice(0, 40)}]` : ''}.${String(el.className?.baseVal ?? el.className ?? '').split(' ').slice(0, 3).join('.')}` : 'page');
  // what is moving right now and will stop by itself (a spinner or a resting glow never does)
  // One that stands still is not moving: Chromium holds back what it doesn't draw, and calls it running.
  const was = new WeakMap(), goes = (a, t) => { const p = was.get(a); was.set(a, t.progress); return p !== t.progress; };
  const seen = (el) => !el?.checkVisibility || el.checkVisibility({ visibilityProperty: true });
  M.moving = () => document.getAnimations().filter((a) => { const t = a.effect?.getComputedTiming(); return a.playState === 'running' && t && Number.isFinite(t.endTime) && seen(a.effect.target) && goes(a, t); });
  M.start = () => {
    Object.assign(M, { on: true, t0: at(), first: 0, last: 0, who: '', seen: new Set() });
    const mark = (el, what) => { const t = at(); M.first ||= t; M.last = t; M.who = `${what} on ${box(el)}`; M.seen.add(what); };
    // the clock starts with the press itself, not with getting the mouse there
    const press = () => { if (!M.pressed) { M.pressed = true; M.t0 = at(); M.first = M.last = 0; } };
    M.pressed = false; for (const e of ['pointerdown', 'keydown', 'contextmenu', 'drop']) addEventListener(e, press, true);
    // springs write to `style` themselves; anything else that changes the page counts too
    const o = new MutationObserver((l) => { for (const m of l) if (m.type !== 'attributes' || m.target.closest?.('body')) mark(m.target, m.type === 'attributes' ? m.attributeName : 'content'); });
    o.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class'] });
    const step = () => { if (!M.on) return; for (const a of M.moving()) mark(a.effect?.target, a.animationName || (a.transitionProperty ? `fade ${a.transitionProperty}` : 'motion')); raf(step); }; raf(step);
    M.off = () => { o.disconnect(); for (const e of ['pointerdown', 'keydown', 'contextmenu', 'drop']) removeEventListener(e, press, true); };
  };
  M.stop = () => {
    M.on = false; M.off();
    // Something left between seen and unseen: an animation that was cut off half-way.
    const half = [...document.querySelectorAll('[style*="opacity"]')].filter((e) => { const o = +e.style.opacity; return o > 0.02 && o < 0.98 && e.getClientRects().length && !e.closest('[aria-hidden=true]'); }).map(box);
    return { react: Math.round(M.first ? M.first - M.t0 : -1), settle: Math.round(M.last ? M.last - M.t0 : 0), who: M.who, what: [...M.seen], still: M.moving().map((a) => `${a.animationName || a.transitionProperty || 'motion'} on ${box(a.effect?.target)}`), half };
  };
}

// Does `act` and films it for `ms`. Returns the measurements and the frames: [{ t, jpg }].
async function film(page, cdp, act, ms) {
  const shot = async () => { const [t, r] = await Promise.all([page.evaluate(() => window.__motion.at() - window.__motion.t0), cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 72, optimizeForSpeed: true })]); return { t: Math.round(t), jpg: Buffer.from(r.data, 'base64') }; };
  await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW });
  await page.evaluate((k) => { window.__motion.slow(k); window.__motion.start(); }, SLOW);
  const frames = [await shot()]; frames[0].t = 0;
  let doing = true, err = null; const done = Promise.resolve(act()).catch((e) => { err = e; }).finally(() => { doing = false; });
  for (;;) { const f = await shot(); frames.push(f); if (err) throw err; if (!doing && f.t > ms) break; if (frames.length > 400) break; }
  await done;
  const m = await page.evaluate(() => window.__motion.stop());
  await page.evaluate(() => window.__motion.slow(1)); await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
  await page.waitForTimeout(250); const end = await shot(); // the resting picture
  return { ...m, frames, end };
}

// How different the frames are, measured by Electron itself on small copies: [share of pixels changed since the
// start, share still to change before the resting picture, brightness 0-255, size].
const compare = (app, frames) => app.evaluate(({ nativeImage }, l) => {
  const size = [], px = l.map((b) => { const i = nativeImage.createFromBuffer(Buffer.from(b, 'base64')); size.push(`${i.getSize().width}x${i.getSize().height}`); return i.resize({ width: 320, quality: 'good' }).toBitmap(); });
  const diff = (a, b) => { let n = 0; const len = Math.min(a.length, b.length); for (let i = 0; i < len; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return a.length === b.length ? n / (len / 4) : 1; };
  const light = (a) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += a[i] + a[i + 1] + a[i + 2]; return s / (a.length / 4) / 3; };
  return px.map((p, k) => [diff(p, px[0]), diff(p, px[px.length - 1]), light(p), size[k]]);
}, frames.map((f) => f.jpg.toString('base64')));

module.exports = { clock, film, compare, SLOW };
