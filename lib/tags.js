// What a tag is, the same for saves and for collections: lower case, no # in front, 24 characters at most.
// Shared by main (library.js) and the windows (renderer/src/tags.ts).
const TAG_LEN = 24, SAVE_TAGS = 20, COLL_TAGS = 8;
const cleanTag = (t) => [...String(t == null ? '' : t).normalize('NFC').replace(/[\s,]+/g, ' ').trim().replace(/^[#\s]+/, '').toLowerCase()].slice(0, TAG_LEN).join('').trim();
/** Cleaned, each once, in the order they came. */
const cleanTags = (list, max = SAVE_TAGS) => [...new Set((Array.isArray(list) ? list : []).filter((t) => typeof t === 'string' || typeof t === 'number').map(cleanTag).filter(Boolean))].slice(0, max);
module.exports = { TAG_LEN, SAVE_TAGS, COLL_TAGS, cleanTag, cleanTags };
