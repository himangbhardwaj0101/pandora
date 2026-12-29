// Videos and sounds: getting them in, and playing them.
//
// Main copies the file and never holds it in memory. The window only opens it, to take a still from a video, the length,
// and a sound's shape. Nothing plays by itself in a list, and only one thing plays at a time, in any window.
import * as React from 'react';
import { api, errText, fileExt, videoSrc, type Item, type Pending, imgSrc } from './api';

const VIDEO = /\.(mp4|m4v|mov|webm)$/i, SOUND = /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac)$/i;
export const KEEPS = 'Pandora saves pictures, videos, sounds, links and text';
export type FileKind = 'image' | 'video' | 'sound';
/** What a file is to Pandora, or null: something it doesn't keep. */
export function fileKind(f: { name?: string; type?: string }): FileKind | null {
  if (f.type?.startsWith('image/')) return 'image';
  return VIDEO.test(f.name || '') ? 'video' : SOUND.test(f.name || '') ? 'sound' : null;
}
export const keeps = (f: { name?: string; type?: string }) => fileKind(f) !== null;
/** While something is dragged over, only its type is known. */
export const keepsType = (t: string) => /^(image|video|audio)\//.test(t);
/** "3 pictures", "2 files": what a batch is called. */
export const batchName = (fs: { name?: string; type?: string }[]) => {
  const k = new Set(fs.map(fileKind)), one = k.size === 1 ? [...k][0] : null, w = one === 'image' ? 'picture' : one || 'file';
  return `${fs.length} ${w}${fs.length === 1 ? '' : 's'}`;
};

export const clock = (s?: number | null) => {
  const n = Math.max(0, Math.round(s || 0)), h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60;
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(n % 60).padStart(2, '0')}`;
};
export const sizeText = (b?: number | null) => (!b ? '' : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(b < 10485760 ? 1 : 0)} MB`);
export const formatOf = (i: Item) => (i.video?.split('.').pop() || '').toUpperCase();

// ---------- getting them in ----------
// Files copied in Explorer come from main as names, not bytes; this is where each one is.
const paths = new WeakMap<File, string>();
/** What was copied as files, as if it had been dropped. */
export async function copiedFiles(): Promise<File[]> {
  return (await api.clipboardFiles().catch(() => [])).map((c) => {
    const f = new File(c.bytes ? [c.bytes] : [], c.name, { type: c.type });
    if (c.path) paths.set(f, c.path);
    return f;
  });
}

const waitFor = (el: HTMLMediaElement, what: string, ms: number) => new Promise<boolean>((resolve) => {
  const end = (ok: boolean) => { window.clearTimeout(t); el.removeEventListener(what, yes); el.removeEventListener('error', no); resolve(ok); };
  const yes = () => end(true), no = () => end(false), t = window.setTimeout(no, ms);
  el.addEventListener(what, yes); el.addEventListener('error', no);
});
type Read = { width?: number; height?: number; length?: number; wave?: number[]; cant?: boolean };

async function readVideo(src: string): Promise<[Read, Uint8Array | null]> {
  const v = document.createElement('video');
  v.muted = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'; v.src = src;
  try {
    if (!(await waitFor(v, 'loadeddata', 12000)) || !v.videoWidth) return [{ cant: true, length: isFinite(v.duration) ? v.duration : 0 }, null];
    if (!isFinite(v.duration)) { v.currentTime = 1e7; await waitFor(v, 'seeked', 4000); } // recordings made in a browser don't say how long they are
    const length = isFinite(v.duration) ? v.duration : v.currentTime;
    const k = Math.min(1, 1600 / v.videoWidth), c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
    const g = c.getContext('2d')!;
    // A little way in, because the first frame is often black. Still black: further in.
    for (const at of [Math.min(1, length * 0.1), length * 0.35]) {
      v.currentTime = at; await waitFor(v, 'seeked', 5000);
      g.drawImage(v, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height).data; let sum = 0, n = 0;
      for (let i = 0; i < d.length; i += 4 * 997) { sum += d[i] + d[i + 1] + d[i + 2]; n++; }
      if (sum / n > 36) break;
    }
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.86));
    return [{ width: v.videoWidth, height: v.videoHeight, length }, b && new Uint8Array(await b.arrayBuffer())];
  } finally { v.removeAttribute('src'); v.load(); }
}

export const BARS = 64;
async function readSound(src: string, bytes: number): Promise<[Read, null]> {
  const a = new Audio(); a.preload = 'metadata'; a.src = src;
  try {
    const ok = await waitFor(a, 'loadedmetadata', 12000);
    let length = ok && isFinite(a.duration) ? a.duration : 0;
    if (!ok) return [{ cant: true }, null];
    // Its shape needs the whole sound opened up, which is many times the file. A long one goes without.
    if (bytes > 40 * 1048576 || length > 20 * 60) return [{ length }, null];
    try {
      const buf = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await (await fetch(src)).arrayBuffer());
      length ||= buf.duration;
      const d = buf.getChannelData(0), step = Math.max(1, Math.floor(d.length / BARS)), wave: number[] = [];
      for (let b = 0; b < BARS; b++) { let sum = 0, n = 0; for (let i = b * step; i < Math.min(d.length, (b + 1) * step); i += 3) { sum += d[i] * d[i]; n++; } wave.push(Math.sqrt(sum / (n || 1))); }
      const top = Math.max(...wave);
      return [{ length, wave: top > 0.0005 ? wave.map((v) => Math.round(Math.sqrt(v / top) * 99)) : undefined }, null];
    } catch { return [{ length }, null]; }
  } finally { a.removeAttribute('src'); a.load(); }
}

const taken = new WeakMap<File, Promise<Pending>>();
/** A file, ready to be saved. Asking again for the same file gives the same answer, so looking for a copy first costs nothing. */
export function take(f: File): Promise<Pending> {
  let p = taken.get(f);
  if (!p) { p = read(f); taken.set(f, p); p.catch(() => taken.delete(f)); }
  return p;
}
const nameOf = (f: File) => (f.name && !/^image\.\w+$/.test(f.name) ? f.name : null);
async function read(f: File): Promise<Pending> {
  const kind = fileKind(f);
  if (!kind) throw new Error(KEEPS);
  if (kind === 'image') return api.pasteImage(new Uint8Array(await f.arrayBuffer()), fileExt(f.type), nameOf(f));
  const at = paths.get(f) || api.pathOf(f);
  const p = at ? await api.openMedia(at, f.name) : await api.openMediaBytes(new Uint8Array(await f.arrayBuffer()), f.name);
  if (p.duplicate) return p;
  try { const [d, still] = kind === 'video' ? await readVideo(p.src) : await readSound(p.src, p.bytes); return { ...p, ...await api.readMedia(p.token, d, still) }; }
  catch (e) { api.discard(p.token); throw e; }
}
/** The save this file already is, if it is. */
export const dupeOf = async (f: File) => (await take(f)).duplicate || null;
/** Straight in, into `target`. */
export async function saveFile(f: File, target: string | null): Promise<Item> {
  const p = await take(f); taken.delete(f);
  return (await api.save(p.token, target ? [target] : [], p.title || '')).item;
}
/** Not saving it after all. */
export function letGo(f: File) { const p = taken.get(f); taken.delete(f); p?.then((x) => api.discard(x.token), () => {}); }

// ---------- one thing playing ----------
let now: HTMLMediaElement | null = null;
/** Something started: everything else stops, in the other window too. */
export function claim(el: HTMLMediaElement) { if (now && now !== el) now.pause(); now = el; last = el === audio ? playing : film?.id || ''; api.playing(); }
export const hush = () => { now?.pause(); };
api.onQuiet(hush);

// Sounds share one player, so a sound goes on while its card is scrolled away or opened, and every place that shows it agrees.
export type Playing = { on: boolean; at: number; length: number; mute: boolean; bad: string };
const still: Playing = { on: false, at: 0, length: 0, mute: false, bad: '' };
let audio: HTMLAudioElement | null = null, playing = '', state = still, last = '';
const told = new Set<() => void>();
const say = (s: Partial<Playing>) => { state = { ...state, ...s }; told.forEach((f) => f()); };
function player() {
  if (audio) return audio;
  audio = new Audio(); audio.preload = 'auto'; audio.defaultPlaybackRate = audio.playbackRate = rate;
  const len = () => (isFinite(audio!.duration) ? audio!.duration : 0);
  audio.addEventListener('timeupdate', () => say({ at: audio!.currentTime, length: len() }));
  audio.addEventListener('durationchange', () => say({ length: len() }));
  audio.addEventListener('play', () => { claim(audio!); say({ on: true }); });
  audio.addEventListener('pause', () => say({ on: false }));
  audio.addEventListener('ended', () => say({ on: false, at: 0 }));
  audio.addEventListener('volumechange', () => say({ mute: audio!.muted }));
  return audio;
}
export function playSound(it: Item, from?: number) {
  const a = player();
  if (playing !== it.id) { a.pause(); playing = it.id; a.muted = false; a.src = videoSrc(it)!; say({ ...still, length: it.length || 0 }); }
  if (from !== undefined) { a.currentTime = from; say({ at: from }); }
  a.play().catch((e) => { if ((e as Error).name !== 'AbortError') say({ on: false, bad: 'Pandora can’t play this one' }); });
}
export function toggleSound(it: Item) { if (playing === it.id && state.on) player().pause(); else playSound(it); }
/** Move to a place in it. While it isn't playing that starts it there. */
export function seekSound(it: Item, part: number) {
  const to = Math.max(0, Math.min(1, part)) * (state.length && playing === it.id ? state.length : it.length || 0);
  if (playing === it.id && state.on) { player().currentTime = to; say({ at: to }); } else playSound(it, to);
}
/** Its save went, or nobody can see it any more. */
export function stopSound(unless?: (id: string) => boolean) { if (playing && !unless?.(playing)) { audio!.pause(); audio!.removeAttribute('src'); audio!.load(); if (last === playing) last = ''; playing = ''; say(still); } }
export const muteSound = () => { if (audio) audio.muted = !audio.muted; };
export const useSound = (id: string) => React.useSyncExternalStore((f) => { told.add(f); return () => { told.delete(f); }; }, () => (playing === id ? state : still));
// A video is one element too, so it can move from its save to the small player and back without missing a beat: the browser
// only stops a video that is still off the page when the task ends.
type Film = { id: string; el: HTMLVideoElement; state: Playing };
let film: Film | null = null, shed: HTMLElement | null = null;
/** Put this save's video in `host`, the one that is playing if it is the same. `start`: a new one begins by itself. */
export function showFilm(it: Item, host: HTMLElement, start: boolean) {
  if (film?.id !== it.id) {
    dropFilm();
    const el = document.createElement('video'), mine: Film = { id: it.id, el, state: { ...still, length: it.length || 0 } };
    const set = (s: Partial<Playing>) => { mine.state = { ...mine.state, ...s }; told.forEach((f) => f()); };
    el.className = 'size-full object-contain'; el.preload = 'metadata'; el.playsInline = true; if (imgSrc(it)) el.poster = imgSrc(it)!;
    el.addEventListener('play', () => { claim(el); set({ on: true }); });
    el.addEventListener('pause', () => set({ on: false })); el.addEventListener('ended', () => set({ on: false }));
    el.addEventListener('timeupdate', () => set({ at: el.currentTime })); el.addEventListener('seeking', () => set({ at: el.currentTime }));
    el.addEventListener('durationchange', () => set({ length: isFinite(el.duration) ? el.duration : it.length || 0 }));
    el.addEventListener('volumechange', () => set({ mute: el.muted })); el.addEventListener('error', () => { if (film === mine) set({ bad: 'Pandora can’t play this one' }); });
    film = mine; el.src = videoSrc(it)!; host.append(el);
    if (start) el.play().catch(() => {});
    told.forEach((f) => f());
  } else host.append(film.el);
}
/** The place that showed it goes: it plays on out of sight until the next one takes it, unless `keep` is off or it stands still. */
export function leaveFilm(id: string, host: HTMLElement, keep: boolean) {
  if (film?.id !== id || film.el.parentElement !== host) return;
  if (!keep) { dropFilm(); return; }
  if (!shed) { shed = document.createElement('div'); shed.hidden = true; document.body.append(shed); }
  shed.append(film.el);
}
export function dropFilm(unless?: (id: string) => boolean) { if (!film || unless?.(film.id)) return; const { el, id } = film; film = null; if (last === id) last = ''; if (now === el) now = null; el.pause(); el.remove(); el.removeAttribute('src'); el.load(); told.forEach((f) => f()); }
export const useFilm = (id: string) => React.useSyncExternalStore((f) => { told.add(f); return () => { told.delete(f); }; }, () => (film?.id === id ? film.state : still));
export const flipFilm = () => { if (film?.el.paused) film.el.play().catch(() => {}); else film?.el.pause(); };
export const seekFilm = (part: number) => { if (film?.state.length) film.el.currentTime = Math.max(0, Math.min(1, part)) * film.state.length; };
export const muteFilm = () => { if (film) film.el.muted = !film.el.muted; };
/** The save whose sound or video was started last, and whether it is playing. */
export const useLast = () => React.useSyncExternalStore((f) => { told.add(f); return () => { told.delete(f); }; }, () => last);
export const isOn = () => !!last && (last === playing ? state.on : !!film?.state.on);
/** How fast sounds play. It stays for the next sound too, until Pandora closes. */
export const RATES = [1, 1.25, 1.5, 2, 0.75];
let rate = 1;
export function setRate(to: number) { rate = to; if (audio) audio.defaultPlaybackRate = audio.playbackRate = to; told.forEach((f) => f()); }
export const useRate = () => React.useSyncExternalStore((f) => { told.add(f); return () => { told.delete(f); }; }, () => rate);
export const openOutside = (it: Item, sayBad: (t: string) => void) => { hush(); api.playOutside(it.id).catch((e) => sayBad(errText(e))); };
