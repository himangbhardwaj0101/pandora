// Spots text that looks like a secret: passwords, API keys and tokens,
// private keys, card numbers. Used by main (to flag a save when it's saved or
// when text is read from its picture) and by the windows (to draw the masked
// version). Nothing leaves the PC; this is only a pattern check.
//
// findSecrets(text) -> [{ kind, start, end }] (sorted, not overlapping)
// maskText(text)    -> the same text with each secret shown as dots
// kindsIn(text)     -> the kinds found, e.g. ['password', 'key']
// describe(kinds)   -> 'a password', 'an API key and a card number', …

const { read, toRaw } = require('./marks');

const RULES = [
  // -----BEGIN … PRIVATE KEY----- blocks
  { kind: 'key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g },
  // well-known token shapes
  { kind: 'key', re: /\b(?:sk|pk|rk)[-_](?:live|test|proj|ant)?[-_]?[A-Za-z0-9_-]{16,}\b/g },
  { kind: 'key', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b/g },
  { kind: 'key', re: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g },
  { kind: 'key', re: /\bAIza[0-9A-Za-z_-]{30,}\b/g },
  { kind: 'key', re: /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/g },
  { kind: 'key', re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g }, // JWT
  { kind: 'key', re: /\bBearer\s+([A-Za-z0-9._~+/-]{20,}=*)/g, group: 1 },
  // "api key: …", "token=…", "secret …" followed by a long value
  { kind: 'key', re: /\b(?:api[ _-]?key|access[ _-]?key|secret(?:[ _-]?key)?|client[ _-]?secret|auth[ _-]?token|access[ _-]?token|token)\b["']?\s*[:=]\s*["']?([A-Za-z0-9._~+/=-]{12,})/gi, group: 1 },
  // "password: …", "pwd=…", "passcode is …", "PIN: 1234"
  { kind: 'password', re: /\b(?:password|passwd|pass ?word|pwd|passcode|pass ?phrase|pass|pin|pswd)s?\s*(?:is\b|[:=])\s*["']?([^\s"',;]{4,64})/gi, group: 1 },
  { kind: 'password', re: /\bpw\s*[:=]\s*["']?([^\s"',;]{4,64})/gi, group: 1 },
  // "password-himang123", "password - abc123", "password → …": a dash or arrow between the label and the value
  { kind: 'password', re: /\b(?:password|passwd|pass ?word|pwd|passcode|pass ?phrase)s?\s*[-–—>→]+\s*(?!(?:protected|less|free|manager|field|reset|policy|strength|hint|input|based|only|required|safe|checker|generator|vault|storage|store|change|confirm|rules?)\b)["']?([^\s"',;]{4,64})/gi, group: 1 },
  // "password himang123": the label then a value that has a digit in it
  { kind: 'password', re: /\b(?:password|passwd|pass ?word|pwd|passcode|pass ?phrase)s?\s+(?=\S*\d)["']?([^\s"',;]{5,64})/gi, group: 1 },
  // card numbers: 13–19 digits, spaces or dashes allowed, must pass the Luhn check
  { kind: 'card', re: /\b(?:\d[ -]?){12,18}\d\b/g, check: (s) => luhn(s.replace(/\D/g, '')) },
];

// ---- passwords nobody labelled ----
// People keep a login as an address and, right after it, the password. What follows an address is judged by its shape,
// and a word with nothing around it only when it could hardly be anything else.
const EMAIL = /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){0,4}\.[A-Za-z]{2,}(?![\w@-])/g;
const USER = /\b(?:user ?name|user ?id|user|login(?: ?id)?|log-?in|e-?mail(?: ?id)?|account)\s*[:=]\s*[^\s,;|]{3,}/gi;
const ORDINARY = [
  /^[a-z][a-z0-9+.-]*:\/\//i, /^(?:www\.)?[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}(?:[/?#].*)?$/i, /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i, // links, file names, addresses
  /^[@#]\w[\w.-]*$/, // handles, hashtags, colours
  /^[A-Z0-9]+(?:[-/][A-Z0-9]+)*$/, // INV-20418
  /[$€£₹]\d/, // Save$500
  /@v?\d+(?:\.\d+)+/, /@(?:\d{1,2}|\d+x)$/i, // react@18.2.0, Icon@2x
  /^(?:only|just|flat|from|now|sale|offers?|prices?|rates?|starting|starts|upto)@/i,
  /^\d{1,2}(?:st|nd|rd|th|am|pm|[:.]\d{2}(?:am|pm)?)$/i,
];
const plain = (w) => ORDINARY.some((re) => re.test(w));
const letterAndDigit = (w) => /[A-Za-z]/.test(w) && /\d/.test(w);
/** Sunrise@4821: small and capital letters, a digit and a symbol, in one word. */
const strong = (w) => /^[\w!@#$%^&*?+~.-]{8,64}$/.test(w) && letterAndDigit(w) && /[a-z]/.test(w) && /[A-Z]/.test(w) && /[!@#$%^&*?]/.test(w) && !/^[a-z]+#\d+$/i.test(w) && !plain(w); // not Order#1204
/** Enough beside an address: letters with a digit, or with a symbol. */
const fair = (w) => /^[^\s/\\<>()[\]{}"'`]{6,64}$/.test(w) && !plain(w) && (/[A-Za-z]/.test(w) && /[!@#$%^&*?]/.test(w.slice(1)) ? true : letterAndDigit(w) && w.length >= 8);

function unlabelled(text) {
  const found = [], add = (start, w) => found.push({ kind: 'password', start, end: start + w.length });
  for (const re of [EMAIL, USER]) for (const m of text.matchAll(re)) {
    if (/^git@/i.test(m[0])) continue;
    const at = m.index + m[0].length, rest = text.slice(at, at + 200);
    // on the same line: after a colon, slash or bar, or as the last word there
    const same = /^(\s*[:|/]\s*|[ \t]*[,;–—>→-]*[ \t]+)(\S+)[ \t]*(?=\r?\n|$)/.exec(rest);
    if (same && !same[1].includes('\n')) { if ((/[:|/]/.test(same[1]) ? fair : strong)(same[2])) add(at + same[1].length, same[2]); continue; }
    // or alone on the next line
    const next = /^([ \t]*(?:\r?\n[ \t]*){1,2}(?:[-*•][ \t]+)?)(\S+)[ \t]*(?=\r?\n|$)/.exec(rest);
    if (next && fair(next[2])) add(at + next[1].length, next[2]);
  }
  for (const m of text.matchAll(/^([ \t]*)(\S{8,64})[ \t]*\r?$/gm)) if (strong(m[2])) add(m.index + m[1].length, m[2]);
  return found;
}

function luhn(d) {
  if (d.length < 13 || d.length > 19 || /^(\d)\1+$/.test(d)) return false;
  let sum = 0, alt = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let n = d.charCodeAt(i) - 48;
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    sum += n; alt = !alt;
  }
  return sum % 10 === 0;
}

function findSecrets(text) {
  if (!text || typeof text !== 'string') return [];
  // Bold or a highlight must not hide a password from the check: look at the words without the signs, and at the
  // address behind a link on its own.
  const words = read(text);
  if (!words.marks.length) return look(text);
  const found = look(words.text).map((s) => ({ ...s, start: toRaw(text, s.start), end: toRaw(text, s.end, true) }));
  if (words.marks.some((m) => m[3])) for (const m of text.matchAll(/\]\(((?:https?:\/\/|mailto:)[^\s()<>]+)\)/g)) for (const s of look(m[1])) found.push({ ...s, start: s.start + m.index + 2, end: s.end + m.index + 2 });
  return found.sort((a, b) => a.start - b.start);
}
function look(text) {
  const found = unlabelled(text);
  for (const r of RULES) {
    r.re.lastIndex = 0;
    let m;
    while ((m = r.re.exec(text))) {
      if (m[0].length === 0) { r.re.lastIndex++; continue; }
      let start = m.index, value = m[0];
      if (r.group && m[r.group]) { value = m[r.group]; start = m.index + m[0].lastIndexOf(value); }
      if (r.check && !r.check(value)) continue;
      // a password rule hit on a plain word like "password: hidden" still counts; skip obvious placeholders
      if (r.kind === 'password' && /^(?:\*+|•+|x+|required|optional|reset|forgot|here|below|field)$/i.test(value)) continue;
      found.push({ kind: r.kind, start, end: start + value.length });
    }
  }
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  for (const f of found) { const last = out[out.length - 1]; if (last && f.start < last.end) { if (f.end > last.end) last.end = f.end; continue; } out.push(f); }
  return out;
}

// Dots for the secret; the last 4 characters of a key or card stay, so you can tell them apart.
function dots(s, kind) {
  const keep = kind === 'password' || s.length < 12 ? 0 : 4;
  return '•'.repeat(Math.min(12, Math.max(6, s.length - keep))) + (keep ? s.slice(-keep) : '');
}

function maskText(text) {
  if (!text) return text;
  const hits = findSecrets(text);
  if (!hits.length) return text;
  let out = '', at = 0;
  for (const h of hits) { out += text.slice(at, h.start) + dots(text.slice(h.start, h.end), h.kind); at = h.end; }
  return out + text.slice(at);
}

function kindsIn(...texts) {
  const s = new Set();
  for (const t of texts) for (const h of findSecrets(t)) s.add(h.kind);
  return ['password', 'key', 'card'].filter((k) => s.has(k));
}

const NAMES = { password: 'a password', key: 'an API key or token', card: 'a card number' };
function describe(kinds) {
  const n = (kinds || []).map((k) => NAMES[k]).filter(Boolean);
  if (!n.length) return 'something private';
  return n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}

module.exports = { findSecrets, maskText, kindsIn, describe };
