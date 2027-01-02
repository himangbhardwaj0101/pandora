// Spots text that looks private: passwords, codes, keys, bank and ID numbers, phone numbers and addresses. Used by main
// (to flag a save when it's saved or when text is read from its picture) and by the windows (to draw the masked
// version). Nothing leaves the PC; this is only a pattern check.
//
// Two levels. 'sure' is masked the moment it's saved. 'ask' stays readable until the person says so, because people
// save phone numbers and addresses to look at them. (The list: Himang, 27 December 2026.)
//
// findSecrets(text, opt) -> [{ kind, start, end }] (sorted, not overlapping); opt: { bare, sure }, see below
// maskText(text, opt)    -> the same text with each secret shown as dots
// kindsIn(…texts)        -> the kinds found, e.g. ['password', 'key']; sureIn(…texts) -> only the ones masked at once
// describe(kinds)        -> 'a password', 'an API key and a card number', …
// partsOf(item)          -> each private thing in a save once: [{ kind, id, value }]
//
// A person can leave one thing readable in a save that is masked: item.bare holds the ids of those (idOf).

const { bare: bareOf, readIds, toRaw } = require('./marks');
const { phrases } = require('./phrase');

/** a: in a sentence. name: as a label. many: in "Don't ask about …". keep: how many characters stay behind the dots. */
const KINDS = {
  password: { a: 'a password', name: 'Password' },
  pin: { a: 'a PIN', name: 'PIN' },
  otp: { a: 'a one-time code', name: 'One-time code' },
  backup: { a: 'backup codes', name: 'Backup codes' },
  answer: { a: 'a security answer', name: 'Security answer' },
  key: { a: 'an API key', name: 'API key', keep: 4 },
  private: { a: 'a private key', name: 'Private key' },
  hook: { a: 'a private link', name: 'Private link' },
  licence: { a: 'a licence key', name: 'Licence key', keep: 4 },
  seed: { a: 'a recovery phrase', name: 'Recovery phrase' },
  card: { a: 'a card number', name: 'Card number', keep: 4 },
  cvv: { a: 'a card security code', name: 'Security code' },
  bank: { a: 'a bank account number', name: 'Bank account', keep: 4 },
  aadhaar: { a: 'an Aadhaar number', name: 'Aadhaar number', keep: 4 },
  pan: { a: 'a PAN', name: 'PAN', keep: 2 },
  ssn: { a: 'a Social Security number', name: 'Social Security number', keep: 4 },
  passport: { a: 'a passport number', name: 'Passport number', keep: 2 },
  driving: { a: 'a driving licence number', name: 'Driving licence', keep: 2 },
  phone: { a: 'a phone number', name: 'Phone number', many: 'phone numbers', ask: true, keep: 3 },
  upi: { a: 'a UPI ID', name: 'UPI ID', many: 'UPI IDs', ask: true },
  dob: { a: 'a date of birth', name: 'Date of birth', many: 'dates of birth', ask: true },
  address: { a: 'a home address', name: 'Home address', many: 'addresses', ask: true },
};
const ORDER = Object.keys(KINDS), isSure = (kind) => !!KINDS[kind] && !KINDS[kind].ask;

const digits = (s) => s.replace(/\D/g, '');
const digitIn = (s) => /\d/.test(s);
const round = (s) => (s.match(/\d+/g) || []).length > 1 && s.match(/\d+/g).every((g) => /00$/.test(g)); // 1000 2000 3000 4000 is a row of amounts
/** Each: kind, how it looks (what's hidden is the first group, or all of it), and a check for the numbers that have one. */
const RULES = [
  // -----BEGIN … PRIVATE KEY----- blocks
  ['private', /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g],
  // well-known token shapes
  ['key', /\b(?:sk|pk|rk)[-_](?:live|test|proj|ant)?[-_]?[A-Za-z0-9_-]{16,}\b/g],
  ['key', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\bAIza[0-9A-Za-z_-]{30,}\b|\bxox[abposr]-[A-Za-z0-9-]{10,}\b|\bwhsec_\w{12,}/g],
  ['key', /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g], // JWT
  ['key', /\bBearer\s+([A-Za-z0-9._~+/-]{20,}=*)/g],
  // links that open something on their own: webhooks, sign-in links, signed files
  ['hook', /https:\/\/(?:hooks\.slack\.com\/services|discord(?:app)?\.com\/api\/webhooks)\/\S+/g],
  ['hook', /https?:\/\/[^\s?]+\?\S*?(?:token|signature|sig|secret|code)=[^\s&]{12,}\S*/gi, digitIn],
  // "api key: …", "token=…", "secret …" followed by a long value
  ['key', /\b(?:api[ _-]?key|access[ _-]?key|secret(?:[ _-]?key)?|client[ _-]?secret|auth[ _-]?token|access[ _-]?token|token)\b["']?\s*[:=]\s*["']?([A-Za-z0-9._~+/=-]{12,})/gi],
  // a line of an .env file: STRIPE_SECRET=…, DB_PASSWORD=…
  ['key', /^(?:export )?[A-Z][A-Z0-9_]{0,60}(?:SECRET|TOKEN|KEY)[ \t]*=[ \t]*["']?([^\s"']{8,})/gm, digitIn],
  ['password', /\w_(?:password|passwd|pass|pwd)["']?[ \t]*[:=][ \t]*["']?([^\s"',;]{4,64})/gi],
  // postgres://user:password@host
  ['password', /\b[a-z][a-z0-9+]{1,20}:\/\/[^\s:/@]{0,64}:([^\s@/]{4,64})@/gi],
  // the wallet's words, only after what they are
  ['seed', /\b(?:seed|recovery|secret|wallet|mnemonic) phrase\b[^\S\n]*:?\s*((?:[a-z]{3,8}\s+){11,23}[a-z]{3,8})\b/gi],
  // PIN: 1234, PIN 1234
  ['pin', /\bpin\s*(?:is\b|[:=])\s*(\d{4,8})\b/gi],
  ['pin', /\bPIN (\d{4})\b/g],
  // OTP 482913, 482913 is your … code
  ['otp', /\b(?:otp|one[- ]time (?:code|password|passcode)|verification code|security code|log-?in code|sign-?in code)\b\D{0,12}(\d{4,8})\b/gi],
  ['otp', /\b(\d{4,8}) is your\b[^\n]{0,30}\b(?:code|otp)\b/gi],
  ['backup', /\b(?:backup|recovery) codes?\b[^\S\n]*:?\s*((?:[a-z0-9]{4,6}[- ][a-z0-9]{4,6}\b[ \t,]*\n?[ \t]*){2,20})/gi, digitIn],
  ['answer', /\b(?:mother['’]?s maiden name|(?:name of (?:your|my) )?first pet|security answer)\b[^\n:]{0,40}:\s*([^\n]{2,40})/gi],
  ['licence', /\b(?:licen[cs]e|serial|product|activation) (?:key|number|code)\s*[:=]?\s*((?:[A-Z0-9]{4,6}-){2,}[A-Z0-9]{4,6})\b/gi],
  // "password: …", "pwd=…", "passcode is …"
  ['password', /\b(?:password|passwd|pass ?word|pwd|passcode|pass ?phrase|pass|pin|pswd)s?["']?\s*(?:is\b|[:=])\s*["']?([^\s"',;]{4,64})/gi],
  ['password', /\bpw\s*[:=]\s*["']?([^\s"',;]{4,64})/gi],
  // "password-himang123", "password - abc123", "password → …": a dash or arrow between the label and the value
  ['password', /\b(?:password|passwd|pass ?word|pwd|passcode|pass ?phrase)s?\s*[-–—>→]+\s*(?!(?:protected|less|free|manager|field|reset|policy|strength|hint|input|based|only|required|safe|checker|generator|vault|storage|store|change|confirm|rules?)\b)["']?([^\s"',;]{4,64})/gi],
  // "password himang123": the label then a value that has a digit in it
  ['password', /\b(?:password|passwd|pass ?word|pwd|passcode|pass ?phrase)s?\s+(?=\S*\d)["']?([^\s"',;]{5,64})/gi],
  // "Wi-Fi: Studio 5G / lantern2026", and what a Wi-Fi QR code says
  ['password', /\bwi-?fi\b[^\n:]{0,40}:[^\n/|]{1,40}[/|]\s*(\S{6,64})/gi],
  ['password', /\bWIFI:[^\n]{0,200}?P:([^;\n]{4,64})/g],
  // card numbers: 13–19 digits, spaces or dashes allowed, must pass the Luhn check
  ['card', /\b(?:\d[ -]?){12,18}\d\b/g, (s) => luhn(digits(s)) && !round(s)],
  ['cvv', /\b(?:cvv2?|cvc2?|csc|security code)\b\D{0,4}(\d{3,4})\b/gi],
  ['bank', /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g, iban],
  ['bank', /\b(?:account|a\/c|acct)\.?\s*(?:(?:number|no|num)\b\.?)?\s*[:=]?\s*(\d{9,18})\b/gi],
  ['bank', /\baccount (?:number|no)\b\.?\s*[:=]?\s*(\d{8})\b/gi],
  ['aadhaar', /(?<![\d+][ -]?)\b[2-9]\d{3}([ -])\d{4}\1\d{4}\b(?![ -]?\d)/g, (s) => verhoeff(digits(s)) && !round(s), 0],
  ['aadhaar', /\b(?:aadhaar|aadhar)\b\D{0,20}([2-9]\d{3}[ -]?\d{4}[ -]?\d{4})\b/gi],
  ['pan', /\b[A-Z]{3}[ABCFGHLJPT][A-Z]\d{4}[A-Z]\b/g],
  ['ssn', /(?<![\d-])(?!000|666|9)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?![\d-])/g],
  ['passport', /\bpassport\b\s*(?:(?:number|no|num)\b\.?)?\s*[:=]?\s*([A-Z]{0,2}\d{6,9})\b/gi],
  ['driving', /\b(?:driving licen[cs]e|driver['’]?s licen[cs]e|dl (?:number|no))\b\.?\s*(?:(?:number|no)\b\.?)?\s*[:=]?\s*([A-Z]{1,5}[- ]?\d[\dA-Z -]{4,15}[\dA-Z])\b/gi],
  // ---- asked about, never masked on its own ----
  ['upi', /\b[\w.-]{3,64}@(?:ok(?:hdfcbank|icici|axis|sbi)|ybl|ibl|axl|paytm|upi|apl)\b(?!\.)/gi],
  ['dob', /\b(?:dob|date of birth|born on|birthday)\b\s*[:=]?\s*(\d{1,2}(?:[/. -]|(?:st|nd|rd|th) )(?:\d{1,2}|[A-Z][a-z]{2,8})[/. ,-]{1,2}\d{2,4})\b/gi],
  ['phone', /(?<![\w.#+-])\+\d{1,3}[ -]?(?:\(?\d{2,5}\)?[ -]?){2,4}\d{2,4}\b/g, (s) => { const n = digits(s).length; return n >= 10 && n <= 14; }],
  ['phone', /\b(?:phone|mobile|mob|cell|call me(?: at| on)?|whatsapp|tel)\b\.?\s*(?:(?:number|no)\b\.?)?\s*[:=]?\s*((?:\(?\d{2,5}\)?[ -]?){2,4}\d{2,4})\b/gi, (s) => { const n = digits(s).length; return n >= 7 && n <= 14; }],
  ['phone', /(?<![\d+-] ?)\b[6-9]\d{4}[ -]\d{5}\b(?!-?\d)|(?<!\d)\(\d{3}\) ?\d{3}-\d{4}\b/g],
  ['address', /\b(?:flat|house|apartment|apt|plot|door)\b\.? *(?:no\.? *)?[A-Z]?-?\d+[^\n]{0,120}(?:\n[^\n]{1,80}){0,2}?\b\d{5,6}\b/gi],
  ['address', /\b\d{1,5} [A-Z][a-z]+(?: [A-Z][a-z]+)? (?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Boulevard|Blvd)\b[^\n]{0,60}\b(?:\d{5}|[A-Z]{1,2}\d[\dA-Z]? ?\d[A-Z]{2})\b/g],
];
/** "password: hidden" still counts, but these say that there is no secret here, or are code that only names one. */
const EMPTY = /^(?:\*+|•+|x+|required|optional|reset|forgot|here|below|field|string|null|undefined|(?:process|import\.meta)\.env.*|\$[({].*|<[^>]*>?|your[-_].*)$/i;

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

/** An IBAN checks itself: mod 97 over its letters and digits must be 1. */
function iban(s) {
  const v = s.replace(/\s/g, ''); if (v.length < 15 || v.length > 34) return false;
  let r = 0;
  for (const c of v.slice(4) + v.slice(0, 4)) for (const x of String(parseInt(c, 36))) r = (r * 10 + +x) % 97;
  return r === 1;
}
/** So does an Aadhaar number (Verhoeff's check digit). */
const TURN = [1, 5, 7, 6, 2, 8, 3, 0, 9, 4];
const step = (a, b) => (a < 5 ? (b < 5 ? (a + b) % 5 : 5 + ((a + b) % 5)) : b < 5 ? 5 + ((a - b) % 5) : (a - b + 5) % 5);
function verhoeff(d) {
  let c = 0;
  [...d].reverse().forEach((x, i) => { let n = +x; for (let k = i % 8; k > 0; k--) n = TURN[n]; c = step(c, n); });
  return c === 0;
}

/** The same words give the same id, whatever the spaces: how a save remembers what was left readable. */
function idOf(value) {
  let h = 0x811c9dc5;
  for (const c of String(value).replace(/\s+/g, '')) h = Math.imul(h ^ c.codePointAt(0), 0x01000193);
  return (h >>> 0).toString(36);
}

/** opt.bare: ids of things that were left readable. opt.sure: only what is masked at once. */
function findSecrets(text, opt) {
  if (!text || typeof text !== 'string') return [];
  const sure = !!opt?.sure, bare = opt?.bare;
  // Bold or a highlight must not hide a password from the check: look at the words without the signs, and at the
  // address behind a link on its own.
  const words = readIds(text);
  let found;
  if (words.text === text) found = look(text, sure);
  else {
    found = look(words.text, sure).map((s) => ({ ...s, start: toRaw(text, s.start, false, words), end: toRaw(text, s.end, true, words) }));
    if (words.marks.some((m) => m[3])) for (const m of text.matchAll(/\]\(((?:https?:\/\/|mailto:)[^\s()<>]+)\)/g)) for (const s of look(m[1], sure)) found.push({ ...s, start: s.start + m.index + 2, end: s.end + m.index + 2 });
    found.sort((a, b) => a.start - b.start);
  }
  return bare?.length ? found.filter((s) => !bare.includes(idOf(bareOf(text.slice(s.start, s.end))))) : found;
}
function look(text, onlySure) {
  const some = /\d/.test(text), found = unlabelled(text).map((f) => ({ ...f, rank: RULES.length }));
  for (const f of phrases(text)) found.push({ kind: 'seed', ...f, rank: 0 });
  RULES.forEach(([kind, re, ok, group = 1], rank) => {
    if (onlySure && !isSure(kind)) return;
    if (!some && NUMBERS.has(kind)) return;
    for (const m of text.matchAll(re)) {
      const value = (m[group] ?? m[0]).trimEnd(), start = m.index + (m[group] == null ? 0 : m[0].lastIndexOf(m[group]));
      if (!value || (ok && !ok(value)) || ((kind === 'password' || kind === 'key') && EMPTY.test(value))) continue;
      found.push({ kind, start, end: start + value.length, rank });
    }
  });
  // Where two meet they are one, called what the rule higher up says. Something that is only asked about never makes
  // a sure one bigger.
  const out = [];
  for (const group of [found.filter((f) => isSure(f.kind)), found.filter((f) => !isSure(f.kind))]) {
    const mine = [];
    for (const f of group.sort((a, b) => a.start - b.start || b.end - a.end)) {
      const last = mine[mine.length - 1];
      if (last && f.start < last.end) { last.end = Math.max(last.end, f.end); if (f.rank < last.rank) { last.rank = f.rank; last.kind = f.kind; } } else mine.push({ ...f });
    }
    out.push(...mine.filter((f) => !out.some((o) => f.start < o.end && o.start < f.end)));
  }
  return out.sort((a, b) => a.start - b.start).map(({ kind, start, end }) => ({ kind, start, end }));
}
/** Kinds that always have a digit: words without one skip all of their rules. */
const NUMBERS = new Set(['pin', 'otp', 'backup', 'licence', 'card', 'cvv', 'bank', 'aadhaar', 'pan', 'ssn', 'passport', 'driving', 'phone', 'dob', 'address', 'hook']);

/** Always eight dots, so they never give the length away; the end of a long number stays, to tell two apart. */
function dots(s, kind) {
  const keep = KINDS[kind]?.keep || 0, tail = s.replace(/\s/g, '');
  return `••••••••${keep && tail.length >= keep + 6 ? ` ${tail.slice(-keep)}` : ''}`;
}

function maskText(text, opt) {
  if (!text) return text;
  const hits = findSecrets(text, opt);
  if (!hits.length) return text;
  let out = '', at = 0;
  for (const h of hits) { out += text.slice(at, h.start) + dots(text.slice(h.start, h.end), h.kind); at = h.end; }
  return out + text.slice(at);
}

function kindsWith(opt, texts) {
  const s = new Set();
  for (const t of texts) for (const h of findSecrets(t, opt)) s.add(h.kind);
  return ORDER.filter((k) => s.has(k));
}
const kindsIn = (...texts) => kindsWith(undefined, texts);
const sureIn = (...texts) => kindsWith({ sure: true }, texts);

/** Each private thing in a save, once, in the order it's written. In a picture or a web page's words only the sure kinds count. */
function partsOf(item) {
  const out = [], opt = item.kind === 'note' ? undefined : { sure: true };
  for (const t of [item.text, item.title, item.url, ...(item.comments || []).map((c) => c.text)]) for (const h of findSecrets(t, opt)) {
    const value = bareOf(t.slice(h.start, h.end)), id = idOf(value);
    if (!out.some((p) => p.id === id)) out.push({ kind: h.kind, id, value });
  }
  return out;
}
/** A masked note is hidden whole when nothing in it was recognised, or when nothing was at the time it was masked. */
const isWhole = (item) => item.kind === 'note' && !!item.masked && (!!item.whole || !findSecrets(item.text).length);

function describe(kinds) {
  const n = (kinds || []).map((k) => KINDS[k]?.a).filter(Boolean);
  if (!n.length) return 'something private';
  if (n.length > 3) return `${n.length} private things`;
  return n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}

module.exports = { KINDS, isSure, findSecrets, maskText, kindsIn, sureIn, describe, dots, idOf, partsOf, isWhole };
