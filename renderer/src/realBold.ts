// Real bold that takes exactly the room of the plain letters. The words of a note are drawn over a text box that can only
// hold plain ones, so a bold letter may not push its neighbours: every bold letter starts where the plain one would, and the
// cursor, the selection and the line breaks stay on the letters. Only the space between letters changes, by a hair.
/** Letters we can place one by one. In other scripts letters join or stack, so those words are drawn a little thicker instead. */
const ONE = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}\p{P}\p{Sc}\p{Sm} ]$/u;
/** Words cut into single letters and stretches that stay whole. */
export function lettersOf(t: string): { t: string; one: boolean }[] {
  const out: { t: string; one: boolean }[] = [], all = [...t];
  all.forEach((c, k) => {
    const one = ONE.test(c) && !/^\p{M}$/u.test(all[k + 1] || ''), last = out[out.length - 1];
    if (one || !last || last.one) out.push({ t: c, one }); else last.t += c;
  });
  return out;
}

const plainAt = new Map<string, number[]>(), boldWide = new Map<string, number>(); // measured once per font
const REPS = 32, STEP = 64; // the browser places things on 1/64 of a pixel
let meter: HTMLElement | null = null;
document.fonts?.addEventListener?.('loadingdone', () => { plainAt.clear(); boldWide.clear(); again.forEach((f) => f()); });
const again = new Set<() => void>();
/** Called when a font has arrived and everything has to be placed anew. */
export const onFonts = (f: () => void) => { again.add(f); return () => { again.delete(f); }; };

type Run = { spans: HTMLElement[]; before: string; text: string; after: string; key: string; font: string; css: string; weight: string; spacing: number };
/** Put every single bold letter ([data-l]) under `root` where the plain one would stand. */
export function placeBold(root: HTMLElement | null) {
  if (!root) return;
  const all = root.querySelectorAll<HTMLElement>('.pd-b [data-l]'); if (!all.length) return;
  // the letters that follow each other, with what stands before and after them
  const runs: Run[] = [], words = root.textContent || '', walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), start = new Map<Node, number>();
  let n = 0; for (let t = walk.nextNode(); t; t = walk.nextNode()) { start.set(t, n); n += t.nodeValue!.length; }
  let run: Run | null = null, end = -1, home: Element | null = null;
  all.forEach((el) => {
    const at = start.get(el.firstChild!)!, long = el.textContent!.length, host = el.parentElement!;
    if (!run || at !== end || host !== home) {
      const b = el.closest('.pd-b')!, plain = getComputedStyle(b.parentElement!), bold = getComputedStyle(el), px = parseFloat(plain.letterSpacing) || 0;
      const font = `${devicePixelRatio}|${bold.fontFamily}|${bold.fontSize}`;
      run = { spans: [], before: words.slice(0, at).match(/[^\n]$/)?.[0] || '', text: '', after: '', key: `${font}|${plain.fontWeight}|${px}`, font: `${font}|${bold.fontWeight}`, css: `font-family:${bold.fontFamily};font-size:${bold.fontSize};`, weight: plain.fontWeight, spacing: px };
      boldOf.set(run, bold.fontWeight); runs.push(run); home = host;
    }
    run.spans.push(el); run.text += el.textContent; end = at + long; run.after = words.slice(end).match(/^[^\n]/u)?.[0] || '';
  });
  // measure what is new, all in one go
  const ask: { el: HTMLElement; done: (el: HTMLElement) => void }[] = [];
  if (!meter) { meter = document.createElement('div'); meter.setAttribute('aria-hidden', 'true'); meter.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden;white-space:pre;contain:strict'; }
  const line = (css: string, text: string, done: (el: HTMLElement) => void) => { const el = document.createElement('span'); el.style.cssText = `position:absolute;left:0;top:0;${css}`; el.textContent = text; ask.push({ el, done }); };
  const idOf = (r: Run) => `${r.key}|${r.before}\u0000${r.text}\u0000${r.after}`;
  if (plainAt.size > 3000) plainAt.clear();
  for (const r of runs) {
    const id = idOf(r);
    if (!plainAt.has(id)) { plainAt.set(id, []); line(`${r.css}font-weight:${r.weight};letter-spacing:${r.spacing}px`, r.before + r.text + r.after, (el) => {
      const range = document.createRange(), node = el.firstChild!, left = el.getBoundingClientRect().left, at: number[] = []; let k = r.before.length;
      for (const s of [...r.spans.map((x) => x.textContent!.length), 0]) { range.setStart(node, Math.min(k, node.nodeValue!.length)); range.setEnd(node, Math.min(k + (s || 1), node.nodeValue!.length)); const b = range.getBoundingClientRect(); at.push((k >= node.nodeValue!.length ? el.getBoundingClientRect().right : b.left) - left); k += s; }
      plainAt.set(id, at);
    }); }
    for (const c of new Set(r.text)) { const wide = `${r.font}|${c}`; if (!boldWide.has(wide)) { boldWide.set(wide, 0); line(`${r.css}font-weight:${boldOf.get(r)};font-kerning:none;font-variant-ligatures:none;letter-spacing:0`, c.repeat(REPS), (el) => boldWide.set(wide, el.getBoundingClientRect().width / REPS)); } }
  }
  if (ask.length) { meter.replaceChildren(...ask.map((a) => a.el)); document.body.append(meter); ask.forEach((a) => a.done(a.el)); meter.remove(); }
  for (const r of runs) { // the browser rounds each letter up to a step, so stay a quarter of one below it
    const at = plainAt.get(idOf(r))!, on = (x: number) => Math.round(x * STEP) / STEP;
    r.spans.forEach((el, k) => { el.style.letterSpacing = `${(on(at[k + 1]) - on(at[k]) - (boldWide.get(`${r.font}|${el.textContent}`) || 0) - 1 / STEP / 4).toFixed(4)}px`; });
  }
}
const boldOf = new WeakMap<Run, string>();
