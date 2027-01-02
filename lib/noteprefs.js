// How someone likes to write (Settings, Notes). Kept as one object in settings.json; anything missing or unknown is
// as it was before there was a choice. Used by main and the windows.
const SIZES = ['s', 'm', 'l'], FONTS = ['sans', 'serif', 'mono'], DONE = ['bottom', 'stay', 'hide'], STYLES = ['bar', 'dial'];
// The buttons of the bar over selected words, in the order they start in.
const TOOLS = ['b', 'i', 'u', 's', 'mark', 'code', 'link', 'head', 'dots', 'nums', 'quote', 'block'];
// What a plain click on a part of the dial that has choices does. For highlights that is the highlight colour.
const FIRST = { under: ['u', 's'], list: ['dots', 'nums', 'list'], head: ['medium', 'large', 'small'], block: ['quote', 'code', 'block'] };
const START = { mark: 'theme', bar: true, style: 'dial', exact: false, size: 'm', font: 'sans', done: 'bottom', spell: true, writer: true, sources: true };
function tidyPrefs(p) {
  p = p && typeof p === 'object' ? p : {};
  const one = (list, v, d) => (list.includes(v) ? v : d), flag = (v, d) => (typeof v === 'boolean' ? v : d);
  const known = (v) => (Array.isArray(v) ? TOOLS.filter((t) => v.includes(t)).sort((a, b) => v.indexOf(a) - v.indexOf(b)) : []), tools = known(p.tools);
  return {
    mark: /^#[0-9a-f]{6}$/i.test(p.mark) ? p.mark.toUpperCase() : START.mark, // a colour of one's own, or the theme's
    bar: flag(p.bar, START.bar), style: one(STYLES, p.style, START.style), // whether anything shows over selected words, and which: the bar or the dial
    exact: flag(p.exact, START.exact), // dressing part of a word: only those letters, or the whole word
    tools: [...tools, ...TOOLS.filter((t) => !tools.includes(t))], off: known(p.off), // every button in its order, and the ones left out
    size: one(SIZES, p.size, START.size), font: one(FONTS, p.font, START.font), done: one(DONE, p.done, START.done),
    first: Object.fromEntries(Object.entries(FIRST).map(([k, of]) => [k, one(of, p.first?.[k], of[0])])), spell: flag(p.spell, START.spell),
    writer: flag(p.writer, START.writer), sources: flag(p.sources, START.sources), // who wrote a note, and the saves it points at, on its page
  };
}
/** The items of a list in the order they are kept: finished ones below the open ones, unless they stay where they are or some sit inside others. */
const inOrder = (items, done) => (done === 'stay' || items.some((i) => i.in) ? items : [...items.filter((i) => !i.done), ...items.filter((i) => i.done)]);
/** The buttons that show, in order. */
const shownTools = (p) => p.tools.filter((t) => !p.off.includes(t));
/** Every button again after the ones that show were moved: the hidden ones keep their places. */
const movedTools = (p, shown) => { let k = 0; return p.tools.map((t) => (p.off.includes(t) ? t : shown[k++])); };
module.exports = { TOOLS, tidyPrefs, inOrder, shownTools, movedTools };
