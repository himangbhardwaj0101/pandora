// How someone likes to write (Settings, Notes). Kept as one object in settings.json; anything missing or unknown is
// as it was before there was a choice. Used by main and the windows.
const SIZES = ['s', 'm', 'l'], FONTS = ['sans', 'serif', 'mono'], DONE = ['bottom', 'stay', 'hide'];
const START = { mark: 'theme', bar: true, size: 'm', font: 'sans', done: 'bottom', spell: true };
function tidyPrefs(p) {
  p = p && typeof p === 'object' ? p : {};
  const one = (list, v, d) => (list.includes(v) ? v : d), flag = (v, d) => (typeof v === 'boolean' ? v : d);
  return {
    mark: /^#[0-9a-f]{6}$/i.test(p.mark) ? p.mark.toUpperCase() : START.mark, // a colour of one's own, or the theme's
    bar: flag(p.bar, START.bar), size: one(SIZES, p.size, START.size), font: one(FONTS, p.font, START.font), done: one(DONE, p.done, START.done), spell: flag(p.spell, START.spell),
  };
}
/** The items of a list in the order they are kept: finished ones below the open ones, unless they stay where they are. */
const inOrder = (items, done) => (done === 'stay' ? items : [...items.filter((i) => !i.done), ...items.filter((i) => i.done)]);
module.exports = { tidyPrefs, inOrder };
