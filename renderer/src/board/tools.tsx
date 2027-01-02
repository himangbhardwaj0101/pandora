// The buttons over what is selected: what each kind of thing can have done to it here (docs 3.2). None of it touches the save.
import * as React from 'react';
import { api, imgSrc, type Item, type PlaceExtra, type PlacePatch, type Placement } from '../api';
import { ArrowToolIcon, CheckIcon, CopyIcon, CropToolIcon, CurveIcon, DeleteIcon, DownloadIcon, DuplicateIcon, EditIcon, ExternalIcon, FadeIcon, FlipIcon, FrontIcon, GrabTextIcon, GroupIcon, LoopIcon, MinimizeIcon, MinusIcon, MuteIcon, PauseIcon, PipetteIcon, PlayIcon, PresentIcon, RetryIcon, StillIcon, TakeOffIcon, TextToolIcon, ThemeIcon, TidyIcon, ToBackIcon, UngroupIcon, VolumeIcon } from '../icons';
import { clock, toggleSound, useSound } from '../media';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { flip, usePlaying } from './Film';
import { INKS } from './Face';
import { cardOf, type Save } from './shape';

export const BAR = 'flex items-center gap-0.5 rounded-full border border-foreground/10 bg-popover p-1 shadow-lg ring-1 ring-black/50';
export function Tool({ title, on, onClick, children, ...rest }: { title: string; on?: boolean; onClick?: () => void; children: React.ReactNode } & Omit<React.ComponentProps<typeof Button>, 'title' | 'onClick'>) {
  return <Button variant='ghost' size='icon' title={title} aria-label={title.replace(/\s+\([^()]+\)$/, '')} aria-pressed={on} onClick={onClick} className={`size-8 flex-none rounded-full ${on ? 'bg-foreground/15 text-foreground' : 'text-foreground/80'}`} {...rest}>{children}</Button>;
}
const Word = ({ on, onClick, children, label }: { on: boolean; onClick: () => void; children: React.ReactNode; label?: string }) => <Button variant='ghost' size='sm' aria-pressed={on} aria-label={label} onClick={onClick} className={`h-8 rounded-full px-2.5 text-xs ${on ? 'bg-foreground/15' : 'text-foreground/80'}`}>{children}</Button>;
export const Line = () => <span aria-hidden className='mx-1 h-4 w-px flex-none bg-foreground/10' />;

function Inks({ now, title, onPick }: { now?: string; title: string; onPick: (c: string | null) => void }) {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant='ghost' size='icon' title={title} aria-label={title} className='size-8 flex-none rounded-full' />}><span className='size-4 rounded-full ring-1 ring-foreground/30 ring-inset' style={{ background: now || 'var(--foreground)' }} /></PopoverTrigger>
      <PopoverContent side='top' sideOffset={10} className='w-auto flex-row gap-1 rounded-full p-1.5'>
        {([['Automatic', null], ...INKS] as [string, string | null][]).map(([n, c]) => <button key={n} type='button' title={n} aria-label={n} aria-pressed={(now || null) === c} onClick={() => onPick(c)} className='grid size-7 place-items-center rounded-full outline-none hover:bg-foreground/10 focus-visible:ring-3 focus-visible:ring-ring/50'><span className='grid size-5 place-items-center rounded-full ring-1 ring-foreground/20 ring-inset' style={{ background: c || 'var(--foreground)' }}>{(now || null) === c && <CheckIcon className={`size-3 ${c ? 'text-white' : 'text-background'}`} />}</span></button>)}
      </PopoverContent>
    </Popover>
  );
}
/** A slider that says what it does once, when it is let go: one drag is one undo step. */
export function Slide({ label, value, min, max, step, say, onLive, onDone }: { label: string; value: number; min: number; max: number; step: number; say: (v: number) => string; onLive?: (v: number) => void; onDone: (v: number) => void }) {
  const [v, setV] = React.useState(value), now = React.useRef(value); React.useEffect(() => { setV(value); now.current = value; }, [value]);
  const end = () => { if (now.current !== value) onDone(now.current); };
  return <label className='flex items-center gap-3 text-sm'><span className='w-12 flex-none text-muted-foreground'>{label}</span><input type='range' min={min} max={max} step={step} value={v} aria-valuetext={say(v)} onChange={(e) => { now.current = Number(e.target.value); setV(now.current); onLive?.(now.current); }} onPointerUp={end} onKeyUp={end} onBlur={end} className='pd-board-range min-w-0 flex-1' /><span className='w-11 flex-none text-right text-xs tabular-nums'>{say(v)}</span></label>;
}
function Fade({ row, set }: { row: Placement; set: (x: Partial<PlaceExtra>) => void }) {
  return <Popover><PopoverTrigger render={<Button variant='ghost' size='icon' title='Fade' aria-label='Fade' className={`size-8 flex-none rounded-full ${row.extra?.fade ? 'bg-foreground/15' : 'text-foreground/80'}`} />}><FadeIcon /></PopoverTrigger>
    <PopoverContent side='top' sideOffset={10} className='w-64 rounded-2xl p-3'><Slide label='Fade' value={Math.round((1 - (row.extra?.fade ?? 1)) * 100)} min={0} max={90} step={5} say={(n) => `${n}%`} onDone={(n) => set({ fade: n ? 1 - n / 100 : undefined })} /></PopoverContent></Popover>;
}
function Loop({ row, it, set }: { row: Placement; it: Item; set: (x: Partial<PlaceExtra>) => void }) {
  const long = it.length || 0, now = row.extra?.loop, [a, b] = Array.isArray(now) ? now : [0, long];
  return <Popover><PopoverTrigger render={<Button variant='ghost' size='icon' title='Loop a section' aria-label='Loop a section' className={`size-8 flex-none rounded-full ${now ? 'bg-foreground/15' : 'text-foreground/80'}`} />}><LoopIcon /></PopoverTrigger>
    <PopoverContent side='top' sideOffset={10} className='w-72 gap-2 rounded-2xl p-3'>
      <Slide label='From' value={a} min={0} max={long} step={0.1} say={clock} onDone={(v) => set({ loop: [Math.min(v, b - 0.5), b] })} />
      <Slide label='To' value={b} min={0} max={long} step={0.1} say={clock} onDone={(v) => set({ loop: [a, Math.max(v, a + 0.5)] })} />
      <span className='flex justify-end gap-1.5 pt-1'><Button size='sm' variant='ghost' className='rounded-full' disabled={!now} onClick={() => set({ loop: undefined })}>No loop</Button><Button size='sm' variant='secondary' className='rounded-full' onClick={() => set({ loop: true })}>Loop all of it</Button></span>
    </PopoverContent></Popover>;
}
function PlayIt({ row, it }: { row: Placement; it: Item }) {
  const film = usePlaying(row.id) === 'sound', s = useSound(it.id), video = it.media === 'video', on = video ? film : s.on;
  return <Tool title={on ? 'Pause' : 'Play'} onClick={() => (video ? flip(row.id) : toggleSound(it))}>{on ? <PauseIcon /> : <PlayIcon />}</Tool>;
}

export type BarActs = {
  set(id: string, x: Partial<PlaceExtra>): void; place(l: PlacePatch[]): void; crop(id: string): void; edit(id: string): void; open(it: Item): void; frameOf(row: Placement, it: Item): void; palette(row: Placement, it: Item): void; copyWords(it: Item): void; refresh(it: Item): void; copyColour(row: Placement, it: Item): void;
  duplicate(): void; group(): void; off(): void; tidy(o: { ids?: string[]; frame?: string }): void; picture(): void; present(frame: string): void; exportFrame(frame: string): void; joinTwo(): void;
};
/** One thing selected, or several. */
export function ItemBar({ rows, its, acts }: { rows: Placement[]; its: (Save | null)[]; acts: BarActs }) {
  const row = rows[0], it = its[0], x = row.extra, many = rows.length > 1, set = (v: Partial<PlaceExtra>) => acts.set(row.id, v), card = !many && it && !it.deletedAt && !it.masked ? cardOf(it) : null, grouped = many && !!x?.group && rows.every((r) => r.extra?.group === x.group);
  return (
    <div role='toolbar' aria-label={many ? `${rows.length} selected` : 'Selected'} className={`${BAR} nodrag nopan`}>
      {many && <><span className='px-2.5 text-xs font-medium tabular-nums'>{rows.length} selected</span><Line />
        <Tool title='Tidy (Ctrl Alt T)' onClick={() => acts.tidy({ ids: rows.map((r) => r.id) })}><TidyIcon /></Tool><Tool title={grouped ? 'Ungroup (Ctrl G)' : 'Group (Ctrl G)'} onClick={acts.group}>{grouped ? <UngroupIcon /> : <GroupIcon />}</Tool>
        {rows.length === 2 && <Tool title='Join with an arrow (A)' onClick={acts.joinTwo}><ArrowToolIcon /></Tool>}</>}
      {(card === 'picture' || card === 'video') && <>
        {card === 'video' && it && <><PlayIt row={row} it={it} /><Tool title={x?.mute ? 'Sound on' : 'Mute'} on={!!x?.mute} onClick={() => set({ mute: x?.mute ? undefined : true })}>{x?.mute ? <MuteIcon /> : <VolumeIcon />}</Tool><Loop row={row} it={it} set={set} /><Tool title='Save this frame' onClick={() => acts.frameOf(row, it)}><StillIcon /></Tool></>}
        {card === 'picture' && it && <><Tool title='Crop' on={!!x?.crop} onClick={() => acts.crop(row.id)}><CropToolIcon /></Tool><Tool title='Flip' on={!!x?.flip} onClick={() => set({ flip: x?.flip ? undefined : true })}><FlipIcon /></Tool><Tool title='Greyscale' on={!!x?.grey} onClick={() => set({ grey: x?.grey ? undefined : true })}><ThemeIcon /></Tool><Fade row={row} set={set} />
          <Tool title='Copy text' disabled={!it.text} onClick={() => acts.copyWords(it)}><GrabTextIcon /></Tool><Tool title='Pull palette' disabled={!it.palette?.length} onClick={() => acts.palette(row, it)}><PipetteIcon /></Tool></>}
      </>}
      {card === 'sound' && it && <><PlayIt row={row} it={it} /><Tool title='Open' onClick={() => acts.open(it)}><ExternalIcon /></Tool></>}
      {card === 'link' && it && <><Tool title='Open the page' onClick={() => void api.openExternal(it.url!)}><ExternalIcon /></Tool><Tool title='Refresh preview' onClick={() => acts.refresh(it)}><RetryIcon /></Tool></>}
      {card === 'colour' && it && <>{(['HEX', 'RGB', 'HSL'] as const).map((k) => <Word key={k} on={(x?.code || 'HEX') === k} onClick={() => set({ code: k === 'HEX' ? undefined : k })}>{k}</Word>)}<Tool title='Copy the code' onClick={() => acts.copyColour(row, it)}><CopyIcon /></Tool></>}
      {card === 'note' && it && <><Tool title='Edit' onClick={() => acts.edit(row.id)}><EditIcon /></Tool><Tool title={x?.folded ? 'Unfold' : 'Fold to its title'} on={!!x?.folded} onClick={() => set({ folded: x?.folded ? undefined : true })}><MinimizeIcon /></Tool></>}
      {!many && row.type === 'text' && <>{(['s', 'm', 'l', 'xl'] as const).map((k) => <Word key={k} label={{ s: 'Small', m: 'Medium', l: 'Large', xl: 'Huge' }[k]} on={(x?.size || 'm') === k} onClick={() => set({ size: k })}>{k.toUpperCase()}</Word>)}<Inks title='Colour' now={x?.colour} onPick={(c) => set({ colour: c || undefined })} /><Tool title='Edit' onClick={() => acts.edit(row.id)}><EditIcon /></Tool></>}
      {!many && row.type === 'frame' && <><Tool title='Rename' onClick={() => acts.edit(row.id)}><EditIcon /></Tool><Tool title='Tidy inside' onClick={() => acts.tidy({ frame: row.id })}><TidyIcon /></Tool><Tool title='Export this frame' onClick={() => acts.exportFrame(row.id)}><DownloadIcon /></Tool><Tool title='Present from here' onClick={() => acts.present(row.id)}><PresentIcon /></Tool></>}
      {(many || card || row.type !== 'save') && <Line />}
      <Tool title='Copy as picture (Ctrl Shift C)' onClick={acts.picture}><CopyIcon /></Tool>
      {row.type !== 'frame' && <><Tool title='To the front (])' onClick={() => acts.place(rows.map((r) => ({ id: r.id, layer: 'front' as const })))}><FrontIcon /></Tool><Tool title='To the back ([)' onClick={() => acts.place([...rows].reverse().map((r) => ({ id: r.id, layer: 'back' as const })))}><ToBackIcon /></Tool></>}
      <Tool title='Duplicate (Ctrl D)' onClick={acts.duplicate}><DuplicateIcon /></Tool>
      <Tool title={row.type === 'save' || many ? 'Take off the board (Del)' : 'Delete (Del)'} onClick={acts.off}>{row.type === 'save' || many ? <TakeOffIcon /> : <DeleteIcon />}</Tool>
    </div>
  );
}
export function ArrowBar({ row, set, onWords, onOff }: { row: Placement; set: (x: Partial<PlaceExtra>) => void; onWords: () => void; onOff: () => void }) {
  const x = row.extra!, ends = x.ends || 'one';
  return (
    <div role='toolbar' aria-label='Arrow' className={`${BAR} nodrag nopan`}>
      <Tool title='Straight' on={!x.curve} onClick={() => set({ curve: undefined })}><MinusIcon /></Tool><Tool title='Curved' on={!!x.curve} onClick={() => set({ curve: true })}><CurveIcon /></Tool><Line />
      <Word on={ends === 'none'} onClick={() => set({ ends: 'none' })}>No ends</Word><Word on={ends === 'one'} onClick={() => set({ ends: undefined })}>One</Word><Word on={ends === 'both'} onClick={() => set({ ends: 'both' })}>Both</Word><Line />
      <Inks title='Colour' now={x.colour} onPick={(c) => set({ colour: c || undefined })} /><Tool title='Words' onClick={onWords}><TextToolIcon /></Tool><Tool title='Delete (Del)' onClick={onOff}><DeleteIcon /></Tool>
    </div>
  );
}

type Part = [number, number, number, number];
/** Which part of the picture shows here. The save keeps all of it. */
export function Crop({ it, now, onDone, onClose }: { it: Item; now?: Part; onDone: (c: Part | null) => void; onClose: () => void }) {
  const [c, setC] = React.useState<Part>(now || [0, 0, 1, 1]), box = React.useRef<HTMLDivElement>(null), least = 0.05;
  const grab = (k: string) => (e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation(); const r = box.current!.getBoundingClientRect(), from = c, sx = e.clientX, sy = e.clientY, el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId); el.focus({ preventScroll: true });
    const move = (ev: PointerEvent) => setC(shift(from, k, (ev.clientX - sx) / r.width, (ev.clientY - sy) / r.height)), up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('lostpointercapture', up); };
    el.addEventListener('pointermove', move); el.addEventListener('lostpointercapture', up);
  };
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  const shift = ([l, t, w, h]: Part, k: string, dx: number, dy: number): Part => {
    if (k === 'move') return [clamp(l + dx, 0, 1 - w), clamp(t + dy, 0, 1 - h), w, h];
    let r = l + w, b = t + h; if (k.includes('w')) l = clamp(l + dx, 0, r - least); if (k.includes('e')) r = clamp(r + dx, l + least, 1); if (k.includes('n')) t = clamp(t + dy, 0, b - least); if (k.includes('s')) b = clamp(b + dy, t + least, 1);
    return [l, t, r - l, b - t];
  };
  const keys = (k: string) => (e: React.KeyboardEvent) => { const s = e.shiftKey ? 0.05 : 0.01, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); setC((v) => shift(v, k, d[0], d[1])); } };
  const pct = (v: number) => `${v * 100}%`, whole = c[2] > 0.999 && c[3] > 0.999, shape = (it.width || 4) / (it.height || 3);
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className='w-auto max-w-[calc(100vw-4rem)] sm:max-w-[calc(100vw-4rem)]'>
        <DialogHeader><DialogTitle>Crop</DialogTitle><DialogDescription>Only on this board. The save keeps the whole picture.</DialogDescription></DialogHeader>
        <div ref={box} className='relative mx-auto touch-none select-none overflow-hidden rounded-lg' style={{ aspectRatio: shape, width: `min(70vw, 720px, ${shape * 58}vh)` }}>
          <img src={imgSrc(it)!} alt='' draggable={false} className='size-full' />
          <div role='group' tabIndex={0} aria-label='The part that shows. Arrow keys move it.' onPointerDown={grab('move')} onKeyDown={keys('move')} className='absolute cursor-move outline-2 outline-white focus-visible:outline-4' style={{ left: pct(c[0]), top: pct(c[1]), width: pct(c[2]), height: pct(c[3]), boxShadow: '0 0 0 4000px rgb(0 0 0 / .6)' }}>
            {(['nw', 'ne', 'sw', 'se'] as const).map((k) => <button key={k} type='button' aria-label={`${{ nw: 'Top left', ne: 'Top right', sw: 'Bottom left', se: 'Bottom right' }[k]} corner. Arrow keys move it.`} onPointerDown={grab(k)} onKeyDown={keys(k)} className={`absolute size-5 rounded-full border-[3px] border-white bg-black/60 outline-none focus-visible:ring-4 focus-visible:ring-white/60 ${k[0] === 'n' ? 'top-1' : 'bottom-1'} ${k[1] === 'w' ? 'left-1' : 'right-1'} ${k === 'nw' || k === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize'}`} />)}
          </div>
        </div>
        <DialogFooter><Button variant='ghost' className='rounded-full' disabled={whole} onClick={() => setC([0, 0, 1, 1])}>Whole picture</Button><Button variant='secondary' className='rounded-full' onClick={onClose}>Cancel</Button><Button className='rounded-full' onClick={() => onDone(whole ? null : c)}>Crop</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
