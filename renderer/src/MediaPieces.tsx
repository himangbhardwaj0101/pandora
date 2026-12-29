// How videos and sounds look: a sound's card with its shape, play button and length, and the players.
import * as React from 'react';
import type { Item } from './api';
import { api, videoSrc, imgSrc } from './api';
import { CloseIcon, DownloadIcon, ExpandIcon, MuteIcon, PadlockIcon, PauseIcon, PlayIcon, SoundIcon, VideoIcon, VolumeIcon } from './icons';
import { flipFilm, isOn, leaveFilm, muteFilm, muteSound, RATES, seekFilm, showFilm, useFilm, setRate, useRate, clock, formatOf, openOutside, seekSound, sizeText, toggleSound, useSound } from './media';
import { shown } from './secrets';
import { Button } from '@/components/ui/button';

const FLAT = Array.from({ length: 64 }, () => 0);
/** The sound's shape, as many bars as fit, lit up to where it is. A long sound without a shape gets an even line. */
function Wave({ it, part, bars, className = '' }: { it: Item; part: number; bars: number; className?: string }) {
  const w = it.wave?.length ? it.wave : FLAT, pick = React.useMemo(() => Array.from({ length: bars }, (_, k) => Math.max(...w.slice(Math.floor(k * w.length / bars), Math.max(Math.floor(k * w.length / bars) + 1, Math.floor((k + 1) * w.length / bars))))), [w, bars]);
  return <span aria-hidden className={`flex items-center gap-[2px] ${className}`}>{pick.map((v, k) => <i key={k} className='min-w-0 max-w-1 flex-1 rounded-full transition-colors duration-150' style={{ height: `${Math.max(10, v)}%`, background: part > 0 && (k + 0.5) / bars <= part ? 'var(--highlight)' : 'color-mix(in oklch, currentColor var(--wave, 34%), transparent)' }} />)}</span>;
}
/** The heights of a sound's bars, 0 to 1, stretched so a quiet recording still shows its shape. Its quietest parts are dots. */
const shapeOf = (it: Item, bars: number) => {
  const w = it.wave?.length ? it.wave : FLAT, l = Array.from({ length: bars }, (_, k) => { const from = Math.floor((k * w.length) / bars), some = w.slice(from, Math.max(from + 1, Math.floor(((k + 1) * w.length) / bars))); return some.reduce((n, v) => n + v, 0) / some.length; });
  const top = Math.max(...l), low = Math.min(...l);
  return l.map((v) => (top - low < 1 ? 0 : ((v - low) / (top - low)) ** 1.25));
};
/** A sound on the Shelf is one dark pill: play, its fine wave, and the time. On a card, and wide when it is opened. */
export function SoundPill({ it, live, wide = false }: { it: Item; live: boolean; wide?: boolean }) {
  const s = useSound(it.id), length = s.length || it.length || 0, part = length ? s.at / length : 0, n = wide ? 72 : 17, l = React.useMemo(() => shapeOf(it, n), [it, n]), go = (p: number) => seekSound(it, p);
  const icon = wide ? 'size-[18px]' : 'size-4', bars = l.map((v, k) => <i key={k} data-lit={part > 0 && (k + 0.5) / n <= part ? '' : undefined} style={{ height: `calc(2px + ${Math.round(v * 100)}% - ${(v * 2).toFixed(2)}px)` }} />);
  return (
    <span className='pd-pilled' data-wide={wide || undefined}>
      {live ? <button type='button' aria-label={`${s.on ? 'Pause' : 'Play'} ${nameFor(it)}`} title={s.on ? 'Pause' : 'Play'} onClick={(e) => { e.stopPropagation(); toggleSound(it); }} className='pd-pilled-go'>{s.on ? <PauseIcon className={icon} /> : <PlayIcon className={`ml-0.5 ${icon}`} />}</button>
        : <span className='pd-pilled-go'><PlayIcon className={`ml-0.5 ${icon}`} /></span>}
      {wide ? <span {...slider(s.at, length)} {...drag(go)} onKeyDown={jumps(s.at, length, go)} className='pd-pilled-wave'>{bars}</span> : <span aria-hidden className='pd-pilled-wave'>{bars}</span>}
      <span className='pd-pilled-time'>{clock(s.on || s.at ? s.at : length)}</span>
    </span>
  );
}
/** A sound opened under the Shelf: its name, the wide pill, how fast it plays, and the file. */
export function SoundWide({ it, reveal }: { it: Item; reveal: boolean }) {
  const s = useSound(it.id), rate = useRate(), [bad, setBad] = React.useState(''), pill = 'h-9 rounded-full px-3.5';
  if (it.cant || s.bad) return <Cant it={it} what={bad || undefined} onBad={setBad} />;
  return (
    <div className='pd-sound-wide'>
      <span className='pd-sound-name flex min-w-0 flex-col px-1'><b className='truncate font-heading text-[17px] font-semibold leading-6'>{shown(it, it.title, reveal) || 'Sound'}</b><span className='truncate text-[13px] leading-5 text-muted-foreground'>{[clock(s.length || it.length), formatOf(it), sizeText(it.bytes)].filter(Boolean).join(' · ')}</span></span>
      <SoundPill it={it} live wide />
      <span className='pd-sound-more flex gap-2'>
        <Button variant='secondary' className={`${pill} tabular-nums`} title='How fast it plays' aria-label={`Speed: ${rate}x. Change it`} onClick={() => setRate(RATES[(RATES.indexOf(rate) + 1) % RATES.length])}>Speed: {rate}x</Button>
        <Button variant='secondary' className={pill} onClick={() => void api.downloadItem(it.id)}><DownloadIcon data-icon='inline-start' />Download</Button>
      </span>
    </div>
  );
}
const drag = (go: (part: number) => void) => ({
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => { if (e.button) return; e.preventDefault(); e.stopPropagation(); const el = e.currentTarget; el.setPointerCapture(e.pointerId); el.focus({ preventScroll: true }); const r = el.getBoundingClientRect(); go((e.clientX - r.left) / r.width); },
  onPointerMove: (e: React.PointerEvent<HTMLElement>) => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; const r = e.currentTarget.getBoundingClientRect(); go(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); },
});
const jumps = (at: number, length: number, go: (part: number) => void) => (e: React.KeyboardEvent) => {
  const d = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5 }[e.key]; if (d === undefined || !length) return;
  e.preventDefault(); e.stopPropagation(); go(Math.max(0, Math.min(1, (at + d) / length)));
};
const slider = (at: number, length: number) => ({ role: 'slider', tabIndex: 0, 'aria-label': 'Where it is', 'aria-valuemin': 0, 'aria-valuemax': Math.round(length), 'aria-valuenow': Math.round(at), 'aria-valuetext': `${clock(at)} of ${clock(length)}` } as const);

const nameFor = (it: Item) => shown(it, it.title) || (it.media === 'sound' ? 'Sound' : 'Video');
/** Play or pause, on a card or in the player. */
export function PlayButton({ it, className = 'size-10', big = false }: { it: Item; className?: string; big?: boolean }) {
  const s = useSound(it.id);
  return <Button size='icon' aria-label={`${s.on ? 'Pause' : 'Play'} ${nameFor(it)}`} title={s.on ? 'Pause' : 'Play'} className={`${className} flex-none rounded-full`} onClick={(e) => { e.stopPropagation(); toggleSound(it); }}>{s.on ? <PauseIcon className={big ? 'size-6' : 'size-4'} /> : <PlayIcon className={big ? 'ml-0.5 size-6' : 'ml-px size-4'} />}</Button>;
}

/** A sound on a card. `live`: its button and shape can be used; without it, it is only a picture of the sound. */
export function SoundFace({ it, size = 'card', live = false, reveal = false }: { it: Item; size?: 'card' | 'clip' | 'mini'; live?: boolean; reveal?: boolean }) {
  const s = useSound(it.id), length = s.length || it.length || 0, part = length ? s.at / length : 0, hidden = !!it.masked && !reveal;
  if (hidden) return <span className='flex size-full flex-col items-center justify-center gap-1.5 bg-card text-muted-foreground'><PadlockIcon className='size-5' />{size !== 'mini' && <span className='text-xs'>Masked sound</span>}</span>;
  if (size === 'mini') return <span className='flex size-full items-center justify-center bg-card px-[14%] text-foreground/80'><Wave it={it} part={part} bars={9} className='h-1/2 w-full max-w-16 justify-center' /></span>;
  const clip = size === 'clip';
  return (
    <span className={`flex size-full flex-col bg-card text-foreground ${clip ? 'gap-2 px-3 pt-3' : 'justify-between gap-2 p-4'}`}>
      {!clip && <span className='flex min-w-0 items-center gap-2 pr-8'><SoundIcon className='size-4 flex-none text-muted-foreground' /><span className='truncate text-sm font-medium'>{nameFor(it)}</span></span>}
      <span className={`flex items-center gap-3 ${clip ? 'h-[60px] pt-8' : 'h-11'}`}>
        {live ? <PlayButton it={it} className={`relative z-[3] ${clip ? 'size-9' : 'size-10'}`} /> : <span className={`flex flex-none items-center justify-center rounded-full bg-foreground/10 ${clip ? 'size-9' : 'size-10'}`}><PlayIcon className='ml-px size-4' /></span>}
        <Wave it={it} part={part} bars={clip ? 26 : 34} className={`min-w-0 flex-1 ${clip ? 'h-9' : 'h-10'}`} />
      </span>
      {!clip && <span className={`truncate text-xs tabular-nums ${s.bad ? 'text-destructive' : 'text-muted-foreground'}`}>{s.bad || (s.on || s.at ? `${clock(s.at)} of ${clock(length)}` : [length ? clock(length) : '', formatOf(it)].filter(Boolean).join(' · '))}</span>}
    </span>
  );
}

/** A sound opened: large shape to move through, and what it is. */
export function SoundPlayer({ it, small = false, reveal = false }: { it: Item; small?: boolean; reveal?: boolean }) {
  const s = useSound(it.id), length = s.length || it.length || 0, go = (p: number) => seekSound(it, p);
  const [bad, setBad] = React.useState('');
  if (it.cant || s.bad) return <Cant it={it} what={bad || undefined} onBad={setBad} />;
  return (
    <div className={`flex size-full flex-col justify-center bg-card text-foreground ${small ? 'gap-3 px-6' : 'gap-6 px-10 max-[760px]:px-6'}`}>
      {!small && <span className='flex min-w-0 items-center gap-2.5'><SoundIcon className='size-5 flex-none text-muted-foreground' /><b className='truncate font-heading text-lg font-semibold'>{shown(it, it.title, reveal)}</b></span>}
      <div {...slider(s.at, length)} {...drag(go)} onKeyDown={jumps(s.at, length, go)} className={`flex cursor-pointer touch-none items-center rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${small ? 'h-20' : 'h-32'}`}><Wave it={it} part={length ? s.at / length : 0} bars={64} className='pointer-events-none size-full justify-between' /></div>
      <div className='flex items-center gap-4'>
        <PlayButton it={it} big={!small} className={small ? 'size-10' : 'size-14'} />
        <span className='text-sm tabular-nums'>{clock(s.at)}<span className='text-muted-foreground'> of {clock(length)}</span></span>
        <Button variant='ghost' size='icon' className='flex-none rounded-full text-muted-foreground' aria-label={s.mute ? 'Sound on' : 'Sound off'} title={s.mute ? 'Sound on' : 'Sound off'} onClick={muteSound}>{s.mute ? <MuteIcon /> : <VolumeIcon />}</Button>
        <span className='ml-auto truncate text-sm text-muted-foreground'>{[formatOf(it), sizeText(it.bytes)].filter(Boolean).join(' · ')}</span>
      </div>
    </div>
  );
}

/** Windows and Pandora don't know every kind of video. The file is safe, so it can be opened elsewhere. */
function Cant({ it, what, onBad }: { it: Item; what?: string; onBad: (t: string) => void }) {
  return (
    <div className='flex size-full flex-col items-center justify-center gap-4 bg-card p-6 text-center text-foreground'>
      {it.media === 'sound' ? <SoundIcon className='size-8 text-muted-foreground' /> : <VideoIcon className='size-8 text-muted-foreground' />}
      <span className='flex max-w-80 flex-col gap-1'><b className='font-semibold'>Pandora can’t play this {it.media}</b><span className='text-pretty text-sm text-muted-foreground'>{what || 'The file is saved and safe. Your own player may know it.'}</span></span>
      <Button variant='secondary' className='rounded-full' onClick={() => openOutside(it, onBad)}>Open in your player</Button>
    </div>
  );
}

/** A video with its own controls. It starts when asked, and stops whatever else was playing. */
type FilmProps = { it: Item; start?: boolean; small?: boolean; /** it may play on in the small player after this one goes */ keep?: boolean };
export const VideoPlayer = (p: FilmProps) => <Film key={p.it.id} {...p} />;
function Film({ it, start = false, small = false, keep = false }: FilmProps) {
  const host = React.useRef<HTMLDivElement>(null), box = React.useRef<HTMLDivElement>(null), s = useFilm(it.id), length = s.length || it.length || 0;
  const [idle, setIdle] = React.useState(false), [bad, setBad] = React.useState(''), t = React.useRef(0);
  const full = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void box.current!.requestFullscreen().catch(() => {}); };
  const stir = () => { setIdle(false); window.clearTimeout(t.current); t.current = window.setTimeout(() => setIdle(true), 2200); };
  const may = React.useRef(keep); may.current = keep;
  React.useLayoutEffect(() => { const h = host.current; if (!h) return; showFilm(it, h, start); return () => { window.clearTimeout(t.current); leaveFilm(it.id, h, may.current && isOn()); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (s.on) stir(); }, [s.on]); // eslint-disable-line react-hooks/exhaustive-deps
  if (it.cant || s.bad) return <Cant it={it} what={bad || undefined} onBad={setBad} />;
  const bar = 'text-white hover:bg-white/15 hover:text-white';
  return (
    <div ref={box} data-video='' onPointerMove={stir} onPointerLeave={() => setIdle(true)} className={`group/video relative size-full overflow-hidden bg-black text-white ${s.on && idle ? 'cursor-none' : ''}`}>
      <div ref={host} className='size-full' onClick={flipFilm} onDoubleClick={full} />
      {!s.on && s.at === 0 && <span aria-hidden className='pointer-events-none absolute left-1/2 top-1/2 flex size-16 -translate-1/2 items-center justify-center rounded-full bg-black/70'><PlayIcon className='ml-1 size-7' /></span>}
      <div className={`absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-linear-to-t from-black/80 to-transparent transition-opacity duration-200 focus-within:opacity-100 ${small ? 'px-2 pb-2 pt-8' : 'px-3 pb-3 pt-12'} ${s.on && idle ? 'opacity-0' : ''}`}>
        <Button variant='ghost' size='icon' className={`${bar} flex-none rounded-full`} aria-label={s.on ? 'Pause' : 'Play'} title={s.on ? 'Pause' : 'Play'} onClick={flipFilm}>{s.on ? <PauseIcon /> : <PlayIcon />}</Button>
        <span className='flex-none text-xs tabular-nums'>{clock(s.at)} / {clock(length)}</span>
        <div {...slider(s.at, length)} {...drag(seekFilm)} onKeyDown={jumps(s.at, length, seekFilm)} className='mx-2 flex h-6 min-w-8 flex-1 cursor-pointer touch-none items-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-white/60'>
          <span className='relative h-1.5 w-full rounded-full bg-white/30'><span className='absolute inset-y-0 left-0 min-w-1.5 rounded-full bg-white' style={{ width: `${length ? Math.min(100, s.at / length * 100) : 0}%` }} /></span>
        </div>
        <Button variant='ghost' size='icon' className={`${bar} flex-none rounded-full`} aria-label={s.mute ? 'Sound on' : 'Sound off'} title={s.mute ? 'Sound on' : 'Sound off'} onClick={muteFilm}>{s.mute ? <MuteIcon /> : <VolumeIcon />}</Button>
        {!small && <Button variant='ghost' size='icon' className={`${bar} flex-none rounded-full`} aria-label='Full screen' title='Full screen' onClick={full}><ExpandIcon /></Button>}
      </div>
    </div>
  );
}


/** What goes on playing after you leave its save: a small player in the corner. Pressing it opens the save where it is now. */
export function MiniPlayer({ it, onOpen, onClose }: { it: Item; onOpen: () => void; onClose: () => void }) {
  const video = it.media === 'video', sound = useSound(it.id), film = useFilm(it.id), s = video ? film : sound, length = s.length || it.length || 0, part = length ? s.at / length : 0;
  const host = React.useRef<HTMLDivElement>(null), go = (p: number) => (video ? seekFilm(p) : seekSound(it, p)), hidden = !!it.masked;
  const name = hidden ? `Masked ${it.media}` : nameFor(it), bars = React.useMemo(() => (hidden ? FLAT.slice(0, 40) : shapeOf(it, 40)), [it, hidden]);
  React.useLayoutEffect(() => { const h = host.current; if (!h) return; showFilm(it, h, false); return () => leaveFilm(it.id, h, true); }, [it.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const small = 'size-8 flex-none rounded-full text-white/75 hover:bg-white/12 hover:text-white';
  return (
    <section aria-label='Playing now' className='pd-mini pd-fade-in' data-video={video || undefined}>
      {video && <button type='button' tabIndex={-1} aria-label={`Open ${name}`} onClick={onOpen} className='pd-mini-film'>
        <div ref={host} className={hidden ? 'invisible size-full' : 'size-full'} />{hidden && <span className='absolute inset-0 flex items-center justify-center text-white/60'><PadlockIcon className='size-5' /></span>}
      </button>}
      <div className='flex items-center gap-1 pb-1 pl-4 pr-2 pt-2'>
        <button type='button' onClick={onOpen} title='Open it' className='flex h-8 min-w-0 flex-1 items-center rounded-full text-left text-[13px] font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-white/50'><span className='truncate'>{name}</span></button>
        <Button variant='ghost' size='icon' className={small} aria-label={s.mute ? 'Sound on' : 'Sound off'} title={s.mute ? 'Sound on' : 'Sound off'} onClick={video ? muteFilm : muteSound}>{s.mute ? <MuteIcon /> : <VolumeIcon />}</Button>
        <Button variant='ghost' size='icon' className={small} aria-label='Stop and close' title='Stop and close' onClick={onClose}><CloseIcon /></Button>
      </div>
      <div className='pd-pilled'>
        <button type='button' aria-label={`${s.on ? 'Pause' : 'Play'} ${name}`} title={s.on ? 'Pause' : 'Play'} onClick={() => (video ? flipFilm() : toggleSound(it))} className='pd-pilled-go'>{s.on ? <PauseIcon className='size-4' /> : <PlayIcon className='ml-0.5 size-4' />}</button>
        <span {...slider(s.at, length)} {...drag(go)} onKeyDown={jumps(s.at, length, go)} className='pd-pilled-wave'>
          {video ? <span className='relative h-1.5 w-full rounded-full bg-white/25'><span className='absolute inset-y-0 left-0 min-w-1.5 rounded-full bg-[var(--one)]' style={{ width: `${Math.min(100, part * 100)}%` }} /></span>
            : bars.map((v, k) => <i key={k} data-lit={part > 0 && (k + 0.5) / bars.length <= part ? '' : undefined} style={{ height: `calc(2px + ${Math.round(v * 100)}% - ${(v * 2).toFixed(2)}px)` }} />)}
        </span>
        <span className='pd-pilled-time'>{clock(s.at)}<span className='text-white/50'> / {clock(length)}</span></span>
      </div>
    </section>
  );
}

/** A video without a picture, on a card. */
export const BareVideo = ({ it, mini = false }: { it: Item; mini?: boolean }) => (
  <span className='flex size-full flex-col items-center justify-center gap-1.5 bg-card px-3 text-center text-muted-foreground'><VideoIcon className='size-6' />{!mini && <span className='max-w-full truncate text-xs'>{it.masked ? 'Masked video' : nameFor(it)}</span>}</span>
);
/** The length, on a video's picture. */
export const Length = ({ it, className = '' }: { it: Item; className?: string }) => (it.media === 'video' && it.length ? <span className={`pointer-events-none flex h-6 items-center gap-1 rounded-full bg-black/75 pl-2 pr-2.5 text-xs font-medium tabular-nums text-white ${className}`}><PlayIcon className='size-3' />{clock(it.length)}</span> : null);
