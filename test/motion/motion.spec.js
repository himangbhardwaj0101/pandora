// Every animation, filmed with the clock slowed down (film.js) and measured.
//
//   npm run test:motion                      all of them; the films land in motion-out/index.html
//   PD_ONLY="^shelf-" npm run test:motion    some of them
//   PD_MODE=light PD_THEME=jade ...          in another look
//
// Each one has to: really move (at least one picture in between, not a jump), stop in time (moments.js says by when),
// leave nothing half-faded or still running, never flash brighter or darker than where it started and ended, and end
// on a picture that stays. How smooth it feels depends on the graphics card: test/perf/feel.js measures that on a real PC.
const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const { GROUPS, eachState, want } = require('../visual/groups');
const { clock, film, compare } = require('./film');
const MOMENTS = require('./moments');

const OUT = path.resolve(process.env.PD_OUT || 'motion-out');
const LIMIT = 450; // the house rule is 350; the rest is one slow frame and the press itself
const look = { ...(process.env.PD_THEME ? { theme: process.env.PD_THEME } : {}), ...(process.env.PD_MODE ? { mode: process.env.PD_MODE } : {}) };

// The films side by side on one page: a row each, with when every picture was taken. Rows are read back from disk,
// so runs in parts add up.
function writePage() {
  const rows = fs.readdirSync(OUT).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  fs.writeFileSync(path.join(OUT, 'index.html'), `<!doctype html><meta charset=utf-8><title>Pandora's animations</title><style>body{background:#222;color:#eee;font:14px system-ui;margin:24px}section{margin:0 0 32px}h2{font-size:16px;margin:0 0 4px}div{display:flex;gap:6px;overflow-x:auto}figure{margin:0;flex:none}img{height:260px;display:block}p{margin:0 0 8px;color:#aaa}.bad{color:#ff8b8b}</style>`
    + rows.map((r) => `<section><h2>${esc(r.name)}</h2><p>stops after ${r.settle} ms (may take ${r.limit}${r.why ? `, ${esc(r.why)}` : ''})</p>${r.bad.map((b) => `<p class=bad>${esc(b)}</p>`).join('')}<div>${r.shots.map((s) => `<figure><img loading=lazy src="${s.file}"><figcaption>${s.t} ms</figcaption></figure>`).join('')}</div></section>`).join(''));
}

for (const [name, moments] of Object.entries(MOMENTS).filter((_, i) => !process.env.PD_HALF || i % 2 === Number(process.env.PD_HALF))) {
  const group = GROUPS.find((g) => g.name === name), errors = [];
  let cdp = null, app = null;
  const shots = moments.map((m) => ({ st: { ...m, go: (p, c) => m.before?.(p, c), keepMouse: true }, size: 'half', name: m.name, m })).filter((x) => want(x.name));
  eachState(`${name} animations`, group, {
    shots, fixture: look,
    started: async (page, c) => {
      app = c.app; await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.addInitScript(clock);
      cdp = await app.context().newCDPSession(page);
      page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (e) => { if (e.type() === 'error' && !/ERR_|Failed to load/.test(e.text())) errors.push(e.text()); });
      page.__c = c;
    },
  }, async (page, id, testInfo) => {
    const { m } = shots.find((x) => x.name === id), limit = m.limit || LIMIT;
    errors.length = 0; await page.waitForTimeout(300);
    const r = await film(page, cdp, () => m.go(page, page.__c), limit + 700);
    const all = [...r.frames, { t: -1, ...r.end }], d = await compare(app, all), last = d[d.length - 1];
    const bad = [], share = (x) => `${(x * 100).toFixed(1)}%`;
    if (r.react < 0 && last[0] < 0.0005) bad.push('nothing happened');
    else if (!d.slice(1, -1).some(([a, b]) => a > 0.0003 && b > 0.0003)) bad.push('it jumps: no picture in between');
    // When it looks finished: from here on every picture is the resting one. The tail of a spring, a hair a frame, doesn't count.
    let k = d.length - 2; while (k > 0 && d[k][1] < 0.0015) k--;
    const looks = m.goesOn ? r.settle : Math.min(r.settle, all[Math.min(k + 1, d.length - 2)].t);
    if (looks > limit) bad.push(`still moving after ${looks} ms, may take ${limit} (${r.who})`);
    if (r.still.length && looks > limit) bad.push(`still running: ${[...new Set(r.still)].slice(0, 4).join(', ')}`);
    if (r.half.length) bad.push(`left half-faded: ${r.half.slice(0, 4).join(', ')}`);
    if (!m.goesOn && d[d.length - 2][1] > 0.004) bad.push(`the last picture changes afterwards by ${share(d[d.length - 2][1])}`);
    const lo = Math.min(d[0][2], last[2]), hi = Math.max(d[0][2], last[2]);
    const flash = d.findIndex(([, , l, size]) => size === d[0][3] && size === last[3] && (l < lo - 25 || l > hi + 25));
    if (flash > 0 && !m.limit) bad.push(`flashes at ${all[flash].t} ms: brightness ${d[flash][2].toFixed(0)}, before ${d[0][2].toFixed(0)}, after ${last[2].toFixed(0)}`);
    if (errors.length) bad.push(`error: ${errors[0].slice(0, 200)}`);

    // Keep eight pictures: the start, six from while it moves, and the end.
    fs.mkdirSync(OUT, { recursive: true });
    const mv = r.frames.filter((f) => f.t > 0 && f.t <= looks + 40), pick = [r.frames[0], ...Array.from({ length: Math.min(6, mv.length) }, (_, k) => mv[Math.round((k * (mv.length - 1)) / Math.max(1, Math.min(6, mv.length) - 1))]), { ...r.end, t: looks }];
    const kept = pick.map((f, k) => { const file = `${id}-${k}.jpg`; fs.writeFileSync(path.join(OUT, file), f.jpg); return { file, t: f.t }; });
    fs.writeFileSync(path.join(OUT, `${id}.json`), JSON.stringify({ name: id, settle: looks, stops: r.settle, react: r.react, limit, why: m.why, pictures: r.frames.length, what: r.what, bad, shots: kept }));
    writePage();
    expect.soft(bad, `${id}: ${r.frames.length} pictures, settles after ${looks} ms`).toEqual([]);
  });
}
