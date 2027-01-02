// Smart collections: a saved search that fills itself. Shared by main and the windows, so both fill them the same way.
const { parseColour } = require('./notes');
const { cleanTag } = require('./tags');

const KINDS = ['picture', 'video', 'sound', 'link', 'colour', 'text', 'note'];
/** The two that are always there. They aren't stored. */
const READY = [
  { id: 'smart-ai', name: 'From AI', rule: { match: 'all', rules: [{ field: 'added_by', is: 'ai' }] } },
  { id: 'smart-week', name: 'Saved this week', rule: { match: 'all', rules: [{ field: 'saved', within_days: 7 }] } }
];

const hexRgb = (h) => { const n = parseInt(String(h).slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
// Lightness and colour the way eyes see them (OKLab), so "near" means the same for every colour.
function lab([r, g, b]) {
  const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const [R, G, B] = [f(r), f(g), f(b)], c = Math.cbrt;
  const l = c(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = c(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = c(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const NEAR = 0.1;
const near = (a, b) => { const x = lab(hexRgb(a)), y = lab(hexRgb(b)); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) <= NEAR; };
const HEX = /^#[0-9a-f]{6}$/i;

const isColour = (i) => i.kind === 'note' && (i.text || '').length < 60 && !!parseColour((i.text || '').trim());
const kindOf = (i) => (i.kind === 'image' ? i.media || 'picture' : isColour(i) ? 'colour' : i.kind);

/** Only the lines that can be used; null when none can. */
function cleanRule(rule) {
  const day = (v) => typeof v === 'string' && !isNaN(Date.parse(v));
  const ok = (r) => {
    if (!r || typeof r !== 'object') return null;
    const text = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : null);
    if (['kind', 'label', 'collection'].includes(r.field)) { const k = 'is_not' in r ? 'is_not' : 'is', v = r.field === 'label' ? cleanTag(r[k]) : text(r[k]); return v && (r.field !== 'kind' || KINDS.includes(v)) ? { field: r.field, [k]: v } : null; }
    if (r.field === 'words') return text(r.contain) && { field: 'words', contain: text(r.contain) };
    if (r.field === 'colour') return HEX.test(r.near || '') ? { field: 'colour', near: r.near } : null;
    if (r.field === 'added_by') return text(r.is) && { field: 'added_by', is: text(r.is) };
    if (r.field === 'saved') { if (Number(r.within_days) > 0) return { field: 'saved', within_days: Math.min(36500, Math.round(Number(r.within_days))) }; for (const k of ['before', 'after']) if (day(r[k])) return { field: 'saved', [k]: r[k] }; }
    return null;
  };
  const rules = (Array.isArray(rule && rule.rules) ? rule.rules : []).map(ok).filter(Boolean).slice(0, 20);
  return rules.length ? { match: rule.match === 'any' ? 'any' : 'all', rules } : null;
}

/** A test for one save. opts.isIn(collection, top): is it that one, or inside it. opts.tagsOf(save): its labels. Words in a
 *  masked save don't count, except its title. */
function ruleTest(rule, { isIn = (c, top) => c === top, tagsOf = (i) => i.tags || [], now = Date.now() } = {}) {
  const line = (r) => {
    const not = 'is_not' in r, v = not ? r.is_not : r.is;
    switch (r.field) {
      case 'kind': return (i) => (kindOf(i) === v) !== not;
      case 'label': return (i) => tagsOf(i).includes(v) !== not;
      case 'collection': return (i) => i.collections.some((c) => isIn(c, v)) !== not;
      case 'words': { const w = r.contain.toLowerCase(); return (i) => [i.title, ...(i.masked ? [] : [i.text, i.url, ...(i.comments || []).map((c) => c.text)])].some((t) => t && t.toLowerCase().includes(w)); }
      case 'colour': return (i) => (isColour(i) ? [hexOf(i.text)] : i.palette || []).some((c) => HEX.test(c) && near(c, r.near));
      case 'added_by': return (i) => (r.is === 'ai' ? !!i.addedBy && i.addedBy !== 'user' : (i.addedBy || 'user') === r.is);
      case 'saved': { const at = (i) => Date.parse(i.createdAt); return r.within_days ? (i) => now - at(i) <= r.within_days * 86400000 : r.before ? (i) => at(i) < Date.parse(r.before) : (i) => at(i) >= Date.parse(r.after); }
      default: return () => false;
    }
  };
  const tests = rule.rules.map(line);
  return rule.match === 'any' ? (i) => tests.some((t) => t(i)) : (i) => tests.every((t) => t(i));
}
function hexOf(text) { const c = parseColour(String(text || '').trim()); return c ? `#${c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}` : ''; }

module.exports = { KINDS, READY, cleanRule, ruleTest, kindOf };
