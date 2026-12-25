// The little something in the corner of the Shelf's bar (Himang, 2026-12-24: "something a bit more quirky", "create all
// and give user the choice"): eyes that live in the box, a box that mutters, a lid, a flame, or the time.
// It moves only while someone is there. Told that they left, it falls asleep: no timer and no animation runs.
import { still } from './glow';
import './shelfPal.css';

export type PalKind = 'eyes' | 'words' | 'box' | 'flame' | 'time';
/** 'here': the mouse is on the bar. 'near': something is being dragged over it. */
export type PalMood = 'away' | 'here' | 'near';
export type Pal = ReturnType<typeof createPal>;
type Acts = { wake(): void; ate(): void; first?(): void; near?(): void; sleep?(): void };

const el = (cls: string, html = '') => { const n = document.createElement('span'); n.className = cls; n.innerHTML = html; return n; };
const svg = (box: string, inner: string) => `<svg viewBox='${box}' aria-hidden='true'>${inner}</svg>`;

// What the box mutters. It never talks about what is on the clipboard.
const LINES = {
  none: ['feed me', 'so empty in here', 'echo… echo…', 'don’t open me'],
  few: ['hi again', 'don’t open me', 'what’s next?', 'I’m not nosy', 'tickles'],
  many: ['getting cosy', 'I need a bigger box', 'don’t open me', 'full of secrets', 'still room, promise'],
  near: ['ooh, gimme', 'is that for me?', 'drop it, drop it', 'yes please'],
  ate: ['ooh, nice one', 'yum', 'mine now', 'got it', 'good taste'],
};
const counted = (n: number) => (n >= 5 && n % 3 === 0 ? [`${n} today, wow`] : null);

/** `today`: how many were saved today. Returns the ways to talk to it. */
export function createPal(host: HTMLElement, kind: PalKind, today = 0) {
  const root = el('pd-pal'); root.dataset.pal = kind; root.dataset.mood = 'away'; root.setAttribute('aria-hidden', 'true');
  host.append(root);
  let n = today, mood: PalMood = 'away', eating = 0, timers: number[] = [];
  const later = (f: () => void, ms: number) => { const t = window.setTimeout(() => { timers = timers.filter((x) => x !== t); f(); }, ms); timers.push(t); };
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const full = () => root.style.setProperty('--full', String(Math.min(1, n / 12)));
  const again = (cls: string, ms: number) => { root.classList.remove(cls); void root.offsetWidth; root.classList.add(cls); later(() => root.classList.remove(cls), ms); };

  const kinds: Record<PalKind, () => Acts> = {
    eyes() {
      root.append(el('slot', '<i class="eye"><i class="pupil"></i><i class="lid"></i></i><i class="eye"><i class="pupil"></i><i class="lid"></i></i>'));
      const blink = () => { if (mood === 'away' || still()) return; if (!eating) again('blink', 170); later(blink, Math.random() < 0.2 ? 260 : rnd(1800, 4600)); };
      return { wake: () => later(blink, 1200), ate: () => {} };
    },
    words() {
      const bubble = el('bubble'), text = el('text'); bubble.append(text); root.append(bubble);
      let last = '';
      const say = (list: string[]) => {
        const all = list.filter((x) => x !== last || list.length === 1); last = all[Math.floor(Math.random() * all.length)] || last;
        text.textContent = '';
        [...last].forEach((c, i) => { const s = document.createElement('i'); s.textContent = c; s.style.animationDelay = `${i * 24}ms`; text.append(s); });
        bubble.style.width = `${text.offsetWidth + 22}px`;
        if (!still()) again('says', 420);
      };
      const small = () => { say(n === 0 ? LINES.none : n < 8 ? LINES.few : LINES.many); if (mood !== 'away') later(small, rnd(4500, 7000)); };
      return { first: () => say(['zzz']), wake: small, sleep: () => say(['zzz']), near: () => say(LINES.near), ate: () => { say(counted(n) || LINES.ate); later(() => mood === 'here' && small(), 4200); } };
    },
    box() {
      root.append(el('crate', svg('0 0 44 40',
        '<g class="glow"><ellipse cx="22" cy="17" rx="15" ry="9"/></g><rect class="snack" x="17" y="-2" width="10" height="10" rx="3"/>'
        + '<g class="lid"><rect x="5" y="11.5" width="34" height="8" rx="3.4"/></g><g class="crate-body"><rect x="7.5" y="18.5" width="29" height="17" rx="5"/><rect class="lock" x="19" y="16.8" width="6" height="7.4" rx="3"/></g>')));
      return { wake() {}, ate() {} };
    },
    flame() {
      const f = 'M16 1C18 9 27 13 27 24A11 11.5 0 0 1 5 24C5 18.5 8.5 16.5 10 12C12 14 12.6 15.4 12.8 17C15.6 13 16.6 7 16 1Z';
      root.append(el('fire', `<i class="size"><i class="lean">${svg('0 0 32 37', `<path class="f3" d="${f}"/><path class="f2" d="${f}"/><path class="f1" d="${f}"/><g class="face"><ellipse cx="12.6" cy="25.6" rx="1.5" ry="2"/><ellipse cx="19.4" cy="25.6" rx="1.5" ry="2"/></g>`)}</i></i>${'<i class="spark"></i>'.repeat(6)}`));
      const blink = () => { if (mood === 'away' || still()) return; again('blink', 170); later(blink, rnd(2200, 5000)); };
      return { wake: () => later(blink, 1500), ate() {} };
    },
    time() {
      root.append(el('clock', '<b></b><b></b><i class="colon">:</i><b></b><b></b>'));
      const half = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12; // 1:49 or 13:49, as this PC says it
      const digits = [...root.querySelectorAll('b')];
      const show = (roll: boolean) => {
        const d = new Date(), h = d.getHours(), t = (half ? String(h % 12 || 12).padStart(2, ' ') : String(h).padStart(2, '0')) + String(d.getMinutes()).padStart(2, '0');
        digits.forEach((b, i) => { if (b.textContent !== t[i]) { b.textContent = t[i]; if (roll && !still()) b.animate([{ transform: 'translateY(60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.34,1.4,.64,1)' }); } b.style.setProperty('--i', String(i)); });
      };
      const tick = () => { show(true); if (mood !== 'away') later(tick, 60050 - (Date.now() % 60000)); };
      return { first: () => show(false), wake: tick, ate() {} };
    },
  };
  const me = kinds[kind]();
  full(); me.first?.();

  const set = (m: string) => { root.dataset.mood = m; };
  const pal = {
    mood(m: PalMood) {
      if (m === mood) return; const was = mood; mood = m;
      if (m === 'away') { timers.forEach((t) => clearTimeout(t)); timers = []; eating = 0; root.classList.remove('blink', 'says', 'ate'); me.sleep?.(); }
      if (!eating) set(m);
      if (was === 'away') me.wake(); if (m === 'near') me.near?.();
      if (m === 'away') pal.look(null);
    },
    /** Where the mouse is on the page. It looks there. */
    look(x: number | null, y = 0) {
      let dx = 0, dy = 0;
      if (x !== null && mood !== 'away') { const r = root.getBoundingClientRect(); dx = x - r.left - r.width / 2; dy = y - r.top - r.height / 2; const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 60) / d; dx *= k; dy *= k; }
      root.style.setProperty('--x', dx.toFixed(3)); root.style.setProperty('--y', dy.toFixed(3));
    },
    /** One was saved. */
    ate(count = n + 1) {
      n = count; full(); if (mood === 'away') return;
      eating++; set('ate'); me.ate(); if (!still()) again('ate', 1300);
      later(() => { eating = 0; set(mood); }, 1700);
    },
    count(k: number) { n = k; full(); },
    destroy() { timers.forEach((t) => clearTimeout(t)); timers = []; root.remove(); },
  };
  return pal;
}
