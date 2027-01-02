// A video on a board: a still until it plays. Players are heavy, so one is only there while it is needed, and at most six
// silent ones play by themselves (B12). With sound, it stops whatever else was making any, in every window.
import * as React from 'react';
import { videoSrc, type Item, type PlaceExtra } from '../api';
import { claim } from '../media';

const SILENT = 6, silent = new Set<string>(), waiting = new Set<() => void>();
const playing = new Map<string, 'sound' | 'silent'>(), told = new Set<() => void>(), els = new Map<string, HTMLVideoElement>();
const say = () => told.forEach((f) => f());
/** Play or pause one placement. Its own Mute decides whether it is heard. */
export function flip(id: string) { if (playing.get(id) === 'sound') playing.delete(id); else playing.set(id, 'sound'); say(); }
export function stopAll() { playing.clear(); say(); }
export const usePlaying = (id: string) => React.useSyncExternalStore((f) => { told.add(f); return () => { told.delete(f); }; }, () => playing.get(id) || null);
/** What is on screen right now, as a picture. */
export async function frameOf(id: string, it: Item): Promise<Uint8Array | null> {
  let v = els.get(id), own = false;
  if (!v || v.readyState < 2) { own = true; v = document.createElement('video'); v.muted = true; v.crossOrigin = 'anonymous'; v.src = videoSrc(it)!; await new Promise((r) => { v!.onloadeddata = r; v!.onerror = r; }); v.currentTime = Math.min(1, (v.duration || 0) * 0.1); await new Promise((r) => { v!.onseeked = r; setTimeout(r, 3000); }); }
  if (!v.videoWidth) return null;
  const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d')!.drawImage(v, 0, 0);
  if (own) { v.removeAttribute('src'); v.load(); }
  const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png')); return b && new Uint8Array(await b.arrayBuffer());
}

/** In one of the six places for silent ones, while it is in sight. */
function useSilent(id: string, want: boolean, ref: React.RefObject<HTMLElement | null>) {
  const [on, setOn] = React.useState(false);
  React.useEffect(() => {
    if (!want || !ref.current) return;
    let seen = false;
    const ask = () => { if (!seen || silent.has(id)) return; if (silent.size < SILENT) { silent.add(id); waiting.delete(ask); setOn(true); } else waiting.add(ask); };
    const leave = () => { waiting.delete(ask); if (silent.delete(id)) { setOn(false); [...waiting].forEach((f) => f()); } };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) ask(); else leave(); }); io.observe(ref.current);
    return () => { io.disconnect(); leave(); };
  }, [id, want]); // eslint-disable-line react-hooks/exhaustive-deps
  return on && want;
}

export function Film({ id, it, extra, silently, style, onBad }: { id: string; it: Item; extra: PlaceExtra | null; /** it may play by itself, without sound */ silently: boolean; style?: React.CSSProperties; onBad: () => void }) {
  const host = React.useRef<HTMLSpanElement>(null), video = React.useRef<HTMLVideoElement>(null), asked = usePlaying(id) === 'sound', alone = useSilent(id, silently && !asked, host), on = asked || alone, loud = asked && !extra?.mute;
  const loop = extra?.loop;
  React.useEffect(() => {
    const v = video.current; if (!v || !on) return;
    els.set(id, v); v.muted = !loud; if (loud) claim(v);
    v.play().catch((e) => { if ((e as Error).name === 'NotSupportedError') onBad(); });
    // Another sound paused it: then it isn't playing any more here either.
    const paused = () => { if (asked && !v.ended && !v.seeking) { playing.delete(id); say(); } }, ended = () => { if (asked && !loop) { playing.delete(id); say(); } };
    v.addEventListener('pause', paused); v.addEventListener('ended', ended);
    return () => { v.removeEventListener('pause', paused); v.removeEventListener('ended', ended); els.delete(id); };
  }, [on, loud, asked, !!loop, id]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    const v = video.current; if (!v || !on || !Array.isArray(loop)) return;
    const [a, b] = loop, back = () => { if (v.currentTime < a - 0.3 || v.currentTime >= b) v.currentTime = a; };
    back(); v.addEventListener('timeupdate', back); return () => v.removeEventListener('timeupdate', back);
  }, [on, Array.isArray(loop) ? loop.join() : '']); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => { playing.delete(id); }, [id]);
  return <span ref={host} className='absolute inset-0'>{on && <video ref={video} src={videoSrc(it)!} crossOrigin='anonymous' playsInline muted={!loud} loop={alone || !!loop} onError={onBad} className='absolute max-w-none object-cover' style={style} />}</span>;
}
