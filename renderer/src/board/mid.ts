// The middle size of a picture, 1024 wide. A board shows many at once, and whole screenshots at once fill the memory.
// The window makes it the first time it is needed, away from the main process, and main keeps it for next time.
import * as React from 'react';
import { api, imgSrc, thumbSrc, type Item } from '../api';

export const SMALL = 520, MID = 1024;
const made = new Map<string, Promise<string>>();
let busy = 0; const line: (() => void)[] = [];
const turn = () => new Promise<void>((go) => { const start = () => { busy++; go(); }; if (busy < 2) start(); else line.push(start); });
const done = () => { busy--; line.shift()?.(); };

function midOf(file: string): Promise<string> {
  let p = made.get(file); if (p) return p;
  const url = `pandora://mid/${encodeURIComponent(file)}`;
  p = (async () => {
    if ((await fetch(url).catch(() => null))?.status === 200) return url; // 204: not made yet
    await turn();
    try {
      const whole = await (await fetch(`pandora://img/${encodeURIComponent(file)}`)).blob(), pic = await createImageBitmap(whole, { resizeWidth: MID, resizeQuality: 'high' });
      const c = new OffscreenCanvas(pic.width, pic.height); c.getContext('2d')!.drawImage(pic, 0, 0); pic.close();
      const b = await c.convertToBlob({ type: 'image/webp', quality: 0.86 });
      await api.boards.keepMid(file, new Uint8Array(await b.arrayBuffer()));
      return url;
    } finally { done(); }
  })();
  made.set(file, p); p.catch(() => made.delete(file));
  return p;
}
/** The smallest copy that is still sharp at `px` wide (in the screen's own pixels). Shows the one it has until the better one is there. */
export function usePicture(it: Item, px: number): string | null {
  // A tall picture's small copy is only its top, so it can't stand in for the whole.
  const top = !!(it.width && it.height && it.height > it.width * 2.5), small = top ? null : thumbSrc(it), whole = imgSrc(it), wide = it.width || 0;
  const want = !whole ? 'none' : !top && px <= SMALL * 1.15 && it.thumb ? 'small' : px <= MID * 1.15 && wide > MID * 1.25 ? 'mid' : 'whole';
  const [mid, setMid] = React.useState<string | null>(null);
  React.useEffect(() => { setMid(null); if (want !== 'mid' || !it.image) return; let on = true; midOf(it.image).then((u) => { if (on) setMid(u); }, () => { if (on) setMid(whole); }); return () => { on = false; }; }, [want, it.image, whole]);
  return want === 'none' ? null : want === 'small' ? small : want === 'whole' ? whole : mid || small || null;
}
