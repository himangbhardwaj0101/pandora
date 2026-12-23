// A save opened on its own page: the picture or video, stepping to the next
// one, and Details at its right. Notes have their own page (NotePage.tsx).
import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api, imgSrc, sourceOf, thumbSrc, type Item, type Library } from './api';
import { pinSaves } from './pins';
import { CommentLayer, useComments } from './Comments';
import { BackIcon, ChevronLeftIcon, ChevronRightIcon, CommentIcon, CopyIcon, DeleteIcon, DetailsIcon, DownloadIcon, ExternalIcon, HideIcon, PadlockIcon, PinIcon, PlayIcon } from './icons';
import { ItemAside, setMasked, useDetails } from './ItemAside';
import { SoundPlayer, VideoPlayer } from './MediaPieces';
import { hits, tip } from './keymap';
import { slide } from './motion';
import { MaskVeil, Thumb, type Toast } from './pieces';
import { askReveal } from './screens';
import { shown } from './secrets';
import { Crumbs } from './shell';
import { Button } from '@/components/ui/button';

export function SavePage({ it, from, pos, lib, all, onBack, onStep, onOpen, onDelete, onCopy, showToast }: {
  it: Item;
  /** the page it was opened from, for the way back */
  from: string;
  /** "3 of 40", or '' where the save isn't in the list behind it */
  pos: string;
  lib: Library; all: Item[];
  onBack: () => void; onStep: (d: number) => void; onOpen: (id: string) => void; onDelete: () => void; onCopy: () => void; showToast: (t: Toast) => void;
}) {
  const details = useDetails();
  const pick = React.useRef<(() => void) | null>(null);
  // A masked save is shown again only while this page is on it.
  const [seen, setSeen] = React.useState<string | null>(null);
  const reveal = seen === it.id, masked = !!it.masked && !reveal;
  const show = () => (reveal ? setSeen(null) : askReveal(() => setSeen(it.id)));
  const cm = useComments(it, { can: !!it.image && !it.video && !masked, reveal, showToast });
  const step = (d: number) => { if (pos) onStep(d); };
  const link = it.url || '';
  const root = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { root.current?.focus({ preventScroll: true }); }, []);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.fullscreenElement || document.querySelector('[role=dialog],[role=alertdialog],[role=menu],[data-slot=popover-content]')) return;
      const el = document.activeElement as HTMLElement | null;
      const typing = !!el && (/^(INPUT|TEXTAREA)$/.test(el.tagName) || el.getAttribute('role') === 'slider' || el.isContentEditable), does = (id: string) => hits(e, id, typing);
      if (e.key === 'Escape') { if (el && /^(INPUT|TEXTAREA)$/.test(el.tagName)) el.blur(); else if (cm.back()) return; else if (details.narrow && details.open) details.setOpen(false); else onBack(); }
      if (does('prev')) step(-1);
      if (does('next')) step(1);
      if (does('comment')) { e.preventDefault(); cm.toggle(); }
      if (does('copy') && !typing && !String(getSelection())) { e.preventDefault(); onCopy(); }
      if (does('remove') && !typing) { e.preventDefault(); onDelete(); }
      if (does('labels')) { e.preventDefault(); if (!details.open) details.setOpen(true); window.setTimeout(() => pick.current?.()); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const sound = it.media === 'sound', w = sound ? 2 : it.width || 4, h = sound ? 1 : it.height || 3;
  const what = it.media || (it.image ? 'image' : 'link');
  const arrow = 'absolute top-1/2 z-[2] size-11 -translate-y-1/2 rounded-full bg-secondary/90';
  return (
    <>
      <header className='drag flex h-14 flex-none items-center gap-3 pr-[136px]'>
        <Crumbs icon={<BackIcon />} page={from} onPage={onBack} here={<span className='truncate'>{shown(it, it.title, reveal) || 'Untitled'}</span>} />
        <div className='no-drag flex flex-none items-center gap-1'>
          {cm.can && <Button variant='ghost' size='icon-lg' className={`rounded-full ${cm.mode ? 'bg-foreground/10 text-highlight' : ''}`} aria-pressed={cm.mode} aria-label='Comment on a part' title={tip('Comment on a part', 'comment')} onClick={cm.toggle}><CommentIcon /></Button>}
          <Button variant='ghost' size='icon-lg' className={`rounded-full ${it.pinned ? 'text-highlight' : ''}`} aria-pressed={!!it.pinned} aria-label={it.pinned ? 'Unpin' : 'Pin to the top'} title={it.pinned ? 'Unpin' : 'Pin to the top'} onClick={() => pinSaves([it], !it.pinned, showToast)}><PinIcon /></Button>
          <Button variant='ghost' size='icon-lg' className={`rounded-full ${it.masked ? 'text-highlight' : ''}`} aria-pressed={!!it.masked} aria-label={it.masked ? 'Stop masking' : 'Mask this save'} title={it.masked ? 'Stop masking' : 'Mask this save (hide it until you choose Show)'} onClick={() => { setSeen(null); setMasked(it, !it.masked, showToast); }}>{it.masked ? <PadlockIcon /> : <HideIcon />}</Button>
          <Button variant='ghost' size='icon-lg' className='rounded-full' aria-label={`Copy ${what}`} title={tip(`Copy ${what}`, 'copy')} onClick={onCopy}><CopyIcon /></Button>
          <Button variant='ghost' size='icon-lg' className='rounded-full' aria-label='Delete save' title={tip('Move to Trash', 'remove')} onClick={onDelete}><DeleteIcon /></Button>
          <Button variant='ghost' size='icon-lg' className={`rounded-full ${details.open ? 'bg-foreground/10' : ''}`} aria-pressed={details.open} aria-label='Details' title={details.open ? 'Hide details' : 'Show details'} onClick={() => details.setOpen(!details.open)}><DetailsIcon /></Button>
        </div>
      </header>
      <div ref={details.ref} className='pd-page-body relative flex min-h-0 flex-1'>
        <div ref={root} tabIndex={-1} className='flex min-w-0 flex-1 flex-col outline-none'>
          <div className='relative flex min-h-0 flex-1 items-center justify-center px-20 pb-4 pt-8 max-[760px]:px-6'>
            {pos && !pos.endsWith(' of 1') && <>
              <Button variant='secondary' size='icon-lg' onClick={() => step(-1)} aria-label='Previous save' title='Previous save (←)' className={`${arrow} left-5`}><ChevronLeftIcon className='size-5' /></Button>
              <Button variant='secondary' size='icon-lg' onClick={() => step(1)} aria-label='Next save' title='Next save (→)' className={`${arrow} right-5`}><ChevronRightIcon className='size-5' /></Button>
            </>}
            {/* As large as fits, never above twice its own size, so a small snip doesn't turn to mush. */}
            <div className='relative size-full [container-type:size]'>
              <AnimatePresence initial={false} mode='popLayout'>
                <motion.div key={it.id} variants={slide} initial='initial' animate='animate' exit='exit' className='absolute inset-0 flex items-center justify-center'>
                  <div className='relative' style={{ width: `min(100cqw, 100cqh * ${w / h}, ${it.width ? it.width * 2 : 640}px)`, aspectRatio: `${w} / ${h}` }}>
                  <div className='relative size-full overflow-hidden rounded-2xl border border-foreground/10 bg-background'>
                    {masked && it.media && !it.image ? <div className='relative size-full bg-card'><MaskVeil onShow={show} /></div>
                    : masked && (it.image || it.thumb) ? (
                      <div className='relative size-full overflow-hidden'><img src={imgSrc(it) || thumbSrc(it)!} alt='' className='size-full scale-110 object-cover blur-3xl' /><MaskVeil onShow={show} /></div>
                    ) : it.video ? it.media === 'sound' ? <SoundPlayer it={it} reveal={reveal} /> : <VideoPlayer it={it} start />
                      : it.image ? <img src={imgSrc(it)!} alt={shown(it, it.title, reveal)} className='size-full object-contain' /> : <Thumb it={it} full reveal={reveal} />}
                    {it.isVideo && !it.video && link && !masked && (
                      <button type='button' onClick={() => api.openExternal(link)} className='absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/25 text-white outline-none transition-colors hover:bg-black/35 focus-visible:bg-black/35'>
                        <span className='flex size-16 items-center justify-center rounded-full bg-background/92 text-foreground ring-1 ring-foreground/15'><PlayIcon className='ml-1 size-7' /></span>
                        <span className='rounded-full bg-background/92 px-3 py-1.5 text-sm font-medium text-foreground'>Play on {sourceOf(it) === 'Web' ? (it.site || 'the site') : sourceOf(it)}</span>
                      </button>
                    )}
                  </div>
                  <CommentLayer cm={cm} />
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
          <div className='flex min-h-16 flex-none items-center gap-2 px-6 pb-5'>
            <span data-fold='move' className='flex-1 whitespace-nowrap text-sm tabular-nums text-muted-foreground'>{pos}</span>
            {link && <Button variant='secondary' size='lg' title={shown(it, link, reveal)} onClick={() => api.openExternal(link)}>Open in browser<ExternalIcon data-icon='inline-end' /></Button>}
            {(it.image || it.media) && <Button size='lg' onClick={async () => { if (await api.downloadItem(it.id)) showToast({ kind: 'ok', text: 'Downloaded', ms: 2200, icon: 'download' }); }}>Download<DownloadIcon data-icon='inline-end' /></Button>}
          </div>
        </div>
        {details.narrow && details.open && <button type='button' aria-label='Hide details' onClick={() => details.setOpen(false)} className='pd-fade-in absolute inset-0 z-[5] cursor-default bg-black/45' />}
        {details.open && <ItemAside key={it.id} it={it} lib={lib} all={all} narrow={details.narrow} reveal={reveal} onReveal={show} pickRef={pick} comments={cm} showToast={showToast} onOpen={onOpen} />}
      </div>
    </>
  );
}
