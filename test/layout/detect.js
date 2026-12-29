// Layout overflow detector. Runs inside a page (executeJavaScript / Playwright
// evaluate) and returns a list of places where text or content does not fit.
//
//   overflow  text spills out of the card, button, row or panel it belongs to
//   clipped   text is cut off by a parent that hides overflow, with no "…"
//   overlap   two pieces of text are drawn on top of each other
//   offscreen text runs past the left or right edge of the window
//   cut-sentence  a sentence ends in "…" instead of wrapping onto a new line
//   truncated text ends in "…" but has no tooltip to read the rest (warning)
//
// Kept dependency-free so the same source can be injected anywhere.
function pandoraDetectLayout(opts) {
  opts = opts || {};
  const TOL = opts.tolerance == null ? 1.5 : opts.tolerance;
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const out = [];
  const seen = new Set();
  const css = (el) => getComputedStyle(el);
  const label = (el) => {
    let s = el.tagName.toLowerCase();
    const id = el.id; if (id) s += '#' + id;
    const role = el.getAttribute('role'); if (role) s += `[role=${role}]`;
    const a = el.getAttribute('aria-label'); if (a) s += `[aria-label="${a.slice(0, 40)}"]`;
    const ds = el.getAttribute('data-slot'); if (ds) s += `[data-slot=${ds}]`;
    return s;
  };
  const path = (el) => { const p = []; for (let e = el; e && e !== document.body && p.length < 5; e = e.parentElement) p.unshift(label(e)); return p.join(' > '); };
  const snip = (t) => t.replace(/\s+/g, ' ').trim().slice(0, 60);
  const add = (kind, el, text, extra) => {
    const key = kind + '|' + path(el) + '|' + snip(text);
    if (seen.has(key)) return; seen.add(key);
    out.push(Object.assign({ kind, text: snip(text), where: path(el) }, extra || {}));
  };
  const hidden = (el) => {
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const s = css(e);
      if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return true;
      if (e.getAttribute('aria-hidden') === 'true' && e.closest('[data-layout-ignore]')) return true;
      if (e.hasAttribute('data-layout-ignore')) return true;
      // screen-reader-only text
      if (s.position === 'absolute' && (s.clip && s.clip !== 'auto' || parseFloat(s.width) <= 1)) return true;
    }
    return false;
  };
  const clips = (s) => s.overflowX !== 'visible';
  const fades = (s) => /gradient/.test(s.maskImage || s.webkitMaskImage || ''); // cut on purpose: it fades out, like a "…"
  const LEAD = 4; // a letter's own box is a little taller than its line, so the last line always "sticks out" by a hair
  // Cut on purpose too: hidden words (only dots, as many as fit), and code in a small card (its lines never wrap).
  const cutOK = (el, text) => /^[•\s]+$/.test(text) || (css(el).whiteSpace === 'pre' && /mono/i.test(css(el).fontFamily));
  const thumb = (el) => !!el.closest('[aria-label="Search Pandora"] button'); // a found note's little picture shows only its top
  const scrolls = (s) => s.overflowX === 'auto' || s.overflowX === 'scroll';
  const isBox = (el, s) => {
    if (el === document.body) return true;
    if (/^(BUTTON|A|LI|LABEL|INPUT|TEXTAREA|SELECT|ARTICLE|SECTION|DIALOG|ASIDE|NAV|HEADER|FOOTER|MAIN)$/.test(el.tagName)) return true;
    const r = el.getAttribute('role'); if (r && /^(button|dialog|menu|menuitem|menuitemradio|menuitemcheckbox|option|listbox|radio|tab|tooltip|alertdialog|status|alert)$/.test(r)) return true;
    if (parseFloat(s.borderLeftWidth) > 0 || parseFloat(s.borderRightWidth) > 0) return true;
    if (s.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor)) return true;
    if (s.boxShadow && s.boxShadow !== 'none') return true;
    return false;
  };
  // A "layer" is anything floating above the page: popups, dialogs, toasts.
  const layerOf = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const s = css(e);
      if (s.position === 'fixed' || (s.position === 'absolute' && s.zIndex !== 'auto') || e.getAttribute('role') === 'dialog' || e.getAttribute('role') === 'menu' || e.getAttribute('role') === 'listbox' || e.hasAttribute('data-side')) return e;
    }
    return document.body;
  };

  // Something laid over a card in a row that scrolls goes out of sight with its card. That is no popup off the screen.
  const inScroller = (el) => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const s = css(a); if (scrolls(s) || scrolls({ overflowX: s.overflowY })) return true; if (s.position === 'fixed') return false; } return false; };

  const texts = [];
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
  for (let n; (n = tw.nextNode());) {
    const el = n.parentElement; if (!el || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION)$/.test(el.tagName) || el.closest('svg')) continue;
    if (hidden(el)) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
    if (!rects.length) continue;
    // what is actually painted: the text cut down by every parent that hides overflow
    const vis = [];
    for (const r0 of rects) {
      let r = { left: r0.left, right: r0.right, top: r0.top, bottom: r0.bottom };
      for (let a = el; a && a !== document.documentElement && r; a = a.parentElement) {
        const s = css(a); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        const c = a.getBoundingClientRect();
        if (s.overflowX !== 'visible') { r.left = Math.max(r.left, c.left); r.right = Math.min(r.right, c.right); }
        if (s.overflowY !== 'visible') { r.top = Math.max(r.top, c.top); r.bottom = Math.min(r.bottom, c.bottom); }
        if (r.right - r.left < 0.5 || r.bottom - r.top < 0.5) r = null;
      }
      if (r) vis.push(r);
    }
    texts.push({ n, el, rects, vis, layer: layerOf(el) });
  }

  for (const t of texts) {
    const { el, rects } = t;
    const L = Math.min(...rects.map((r) => r.left)), R = Math.max(...rects.map((r) => r.right));
    const T = Math.min(...rects.map((r) => r.top)), B = Math.max(...rects.map((r) => r.bottom));
    let boxDone = false, inHScroll = false;
    for (let a = el; a && a !== document.documentElement; a = a.parentElement) {
      const s = css(a); const r = a.getBoundingClientRect();
      if (clips(s)) {
        if (scrolls(s)) { inHScroll = inHScroll || a.scrollWidth > a.clientWidth + 1; break; }
        // a clipping parent: text past its edge is cut off
        const cl = r.left + a.clientLeft, cr = cl + a.clientWidth;
        // where words wrap and spaces are kept, the space at the end of a line hangs over the edge
        const hang = /pre-wrap|break-spaces/.test(css(el).whiteSpace) ? parseFloat(css(el).fontSize) * 0.4 : 0;
        if (cutOK(el, t.n.nodeValue)) boxDone = true;
        else if (R > cr + TOL + hang || L < cl - TOL) {
          if (s.textOverflow === 'ellipsis' || css(el).textOverflow === 'ellipsis') {
            // names may end in "…" (the app shows the rest on hover), sentences must wrap
            const full = (a.textContent || '').trim();
            const sentence = /[.!?]$/.test(full) && full.split(/\s+/).length >= 4; // names and titles may be long, sentences end in . ! ?
            const tip = el.closest('[title]') || a.closest('[title]') || document.documentElement.hasAttribute('data-auto-title');
            if (sentence) add('cut-sentence', a, full);
            else if (!tip) add('truncated', a, t.n.nodeValue);
          } else if (!fades(s) && !(s.webkitLineClamp && s.webkitLineClamp !== 'none')) add('clipped', a, t.n.nodeValue, { by: Math.round(Math.max(R - cr, cl - L)) });
          boxDone = true;
        }
        if (s.overflowY !== 'visible' && !scrolls({ overflowX: s.overflowY }) && !fades(s) && !thumb(el) && (B > r.bottom + LEAD + (s.overflowY === 'clip' ? parseFloat(s.overflowClipMargin) || 0 : 0)) && !(s.webkitLineClamp && s.webkitLineClamp !== 'none')) { add('clipped', a, t.n.nodeValue, { by: Math.round(B - r.bottom), axis: 'y' }); boxDone = true; }
        break;
      }
      if (!boxDone && a !== el && isBox(a, s) && a !== document.body) {
        const bl = r.left, br = r.right;
        if (R > br + TOL || L < bl - TOL) { add('overflow', a, t.n.nodeValue, { by: Math.round(Math.max(R - br, bl - L)) }); boxDone = true; }
      }
    }
    const VR = t.vis.length ? Math.max(...t.vis.map((r) => r.right)) : 0, VL = t.vis.length ? Math.min(...t.vis.map((r) => r.left)) : 0;
    if (!inHScroll && t.vis.length && (VR > vw + TOL || VL < -TOL) && t.layer === document.body) add('offscreen', el, t.n.nodeValue, { by: Math.round(Math.max(VR - vw, -VL)) });
    if (t.layer !== document.body && !inScroller(t.layer)) {
      const lr = t.layer.getBoundingClientRect();
      if (lr.right > vw + TOL || lr.left < -TOL || lr.bottom > vh + TOL || lr.top < -TOL) add('offscreen', t.layer, t.n.nodeValue, { by: Math.round(Math.max(lr.right - vw, -lr.left, lr.bottom - vh, -lr.top)), popup: true });
    }
  }

  // overlaps between different pieces of text in the same layer
  const hit = (a, b) => { const w = Math.min(a.right, b.right) - Math.max(a.left, b.left); const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return w > 2 && h > 3; };
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const A = texts[i], Bt = texts[j];
    if (A.el.closest('.pd-fold-paper') && A.el.closest('.pd-fold-paper') === Bt.el.closest('.pd-fold-paper')) continue; // one tilted paper: its upright boxes always cross
    if (A.layer !== Bt.layer || A.el === Bt.el || A.el.contains(Bt.el) || Bt.el.contains(A.el)) continue;
    if (A.vis.some((ra) => Bt.vis.some((rb) => hit(ra, rb)))) {
      // make sure both are actually painted there (not covered by a card above)
      const ra = A.vis.find((r) => Bt.vis.some((rb) => hit(r, rb))); const rb = Bt.vis.find((r) => hit(ra, r));
      const x = (Math.max(ra.left, rb.left) + Math.min(ra.right, rb.right)) / 2, y = (Math.max(ra.top, rb.top) + Math.min(ra.bottom, rb.bottom)) / 2;
      const top = document.elementFromPoint(x, y);
      if (top && (A.el.contains(top) || top.contains(A.el) || Bt.el.contains(top) || top.contains(Bt.el))) add('overlap', A.el, A.n.nodeValue + ' ✕ ' + Bt.n.nodeValue);
    }
  }
  // A bar of buttons that has to be scrolled hides some of them, and nothing says so.
  for (const el of document.querySelectorAll('[role=toolbar]')) if (!hidden(el) && css(el).overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 2) add('clipped', el, el.textContent, { by: el.scrollWidth - el.clientWidth });
  if (document.documentElement.scrollWidth > vw + 1) out.push({ kind: 'offscreen', text: '(page scrolls sideways)', where: 'html', by: document.documentElement.scrollWidth - vw });
  return out;
}
if (typeof module !== 'undefined') module.exports = { pandoraDetectLayout, source: pandoraDetectLayout.toString() };
