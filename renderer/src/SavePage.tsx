// A save opened on its own page: the picture or video, stepping to the next
// one, and Details at its right. Notes have their own page (NotePage.tsx).
import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api, imgSrc, sourceOf, thumbSrc, type Item, type Library } from './api';
import { PinButton } from './PinButton';
import { pinSaves } from './pins';
import { CommentLayer, useComments } from './Comments';
import { BackIcon, ChevronLeftIcon, ChevronRightIcon, CommentIcon, CopyIcon, DeleteIcon, DetailsIcon, DownloadIcon, ExternalIcon, HideIcon, PadlockIcon, PlayIcon } from './icons';
import { ItemAside, type PickNow, setMasked, useDetails } from './ItemAside';
import { SoundPlayer, VideoPlayer } from './MediaPieces';
import { hits, tip } from './keymap';
import { Act, NamePill } from './NamePill';
import { slide } from './motion';
import { MaskVeil, Thumb, type Toast } from './pieces';
import { askReveal } from './screens';
import { ASK_FRAME, MaskAsk, useCommentAsk } from './MaskAsk';
import { dropFilm } from './media';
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
  const pick = React.useRef<PickNow | null>(null);
  // A masked save is shown again only while this page is on it.
  const [seen, setSeen] = React.useState<string | null>(null);
  const reveal = seen === it.id, masked = !!it.masked && !reveal;
  const show = () => (reveal ? setSeen(null) : askReveal(() => setSeen(it.id)));
  const [asking, askedIt] = useCommentAsk(it);
  React.useEffect(() => { if (masked) dropFilm((id) => id !== it.id); }, [masked, it.id]); // hidden while it played: it stops, not only out of sight
  const cm = useComments(it, { can: !!it.image && !it.video && !masked, reveal, showToast });
  const step = (d: number) => { if (pos) onStep(d); };
  const link = it.url || '';
  const [did, setDid] = React.useState<'mask' | 'copy' | 'down' | null>(null); // what the bar just did, said for a moment
  React.useEffect(() => { if (!did) return; const t = window.setTimeout(() => setDid(null), 1400); return () => window.clearTimeout(t); }, [did]);
  React.useEffect(() => { setDid(null); }, [it.id]);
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
      const w = does('labels') ? 'labels' : does('collections') ? 'collections' : null;
      if (w) { e.preventDefault(); if (!details.open) details.setOpen(true); window.setTimeout(() => pick.current?.(w)); }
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
                    ) : it.video ? it.media === 'sound' ? <SoundPlayer it={it} reveal={reveal} /> : <VideoPlayer it={it} start keep={!it.masked} />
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
          {/* The bar is centred on the preview, so it stays under the picture with Details open or closed. Words give way first in a small window. */}
          <div className='@container flex-none px-6 pb-5'>
          <div className='grid min-h-11 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3'>
            <span data-fold='move' className='truncate text-sm tabular-nums text-muted-foreground'>{pos}</span>
            <NamePill lead label='What to do with this save' className='pd-save-bar'>
              {cm.can && <Act icon={<CommentIcon />} word='Comment' aria-pressed={cm.mode} aria-label='Comment on a part' title={tip('Comment on a part', 'comment')} onClick={cm.toggle} />}
              <PinButton words on={!!it.pinned} onChange={(to) => pinSaves([it], to, showToast)} />
              <Act icon={it.masked ? <PadlockIcon /> : <HideIcon />} word={it.masked ? 'Unmask' : 'Mask'} done={did === 'mask' ? 'Masked' : ''} aria-pressed={!!it.masked} aria-label={it.masked ? 'Stop masking' : 'Mask this save'} title={it.masked ? 'Stop masking' : 'Mask this save (hide it until you choose Show)'} onClick={() => { setSeen(null); if (!it.masked) setDid('mask'); setMasked(it, !it.masked, showToast); }} />
              <Act icon={<CopyIcon />} word='Copy' done={did === 'copy' ? 'Copied' : ''} aria-label={`Copy ${what}`} title={tip(`Copy ${what}`, 'copy')} onClick={() => { onCopy(); setDid('copy'); }} />
              {(it.image || it.media) && <Act icon={<DownloadIcon />} word='Download' done={did === 'down' ? 'Saved' : ''} aria-label='Download' title='Download' onClick={async () => { if (await api.downloadItem(it.id)) { setDid('down'); showToast({ kind: 'ok', text: 'Downloaded', ms: 2200, icon: 'download' }); } }} />}
              <Act icon={<DeleteIcon />} word='Delete' aria-label='Delete save' title={tip('Move to Trash', 'remove')} onClick={onDelete} />
              <Act icon={<DetailsIcon />} word={details.open ? 'Collapse details' : 'Expand details'} aria-expanded={details.open} aria-label={details.open ? 'Collapse details' : 'Expand details'} title={details.open ? 'Collapse details' : 'Expand details'} onClick={() => details.setOpen(!details.open)} />
            </NamePill>
            <div className='flex items-center justify-end'>
              {link && <Button variant='secondary' size='lg' aria-label='Open in browser' title={shown(it, link, reveal)} onClick={() => api.openExternal(link)} className='@max-[720px]:size-9 @max-[720px]:p-0'><span className='@max-[720px]:hidden'>Open in browser</span><ExternalIcon data-icon='inline-end' /></Button>}
            </div>
          </div>
          </div>
        </div>
        {asking && <div className='absolute right-4 bottom-4 z-[7] max-w-[calc(100%-32px)]'><div className={`${ASK_FRAME} max-w-full`}><MaskAsk key={asking[0].id} it={it} ask={asking} onGone={askedIt} /></div></div>}
        {details.narrow && details.open && <button type='button' aria-label='Collapse the details' onClick={() => details.setOpen(false)} className='pd-fade-in absolute inset-0 z-[5] cursor-default bg-black/45' />}
        {details.open && <ItemAside key={it.id} it={it} lib={lib} all={all} narrow={details.narrow} reveal={reveal} onReveal={show} pickRef={pick} comments={cm} showToast={showToast} onOpen={onOpen} />}
      </div>
    </>
  );
}
