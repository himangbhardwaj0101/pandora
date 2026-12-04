import * as React from 'react';
import { createRoot } from 'react-dom/client';
import {
  RiAddLine, RiArrowDownSLine, RiArrowRightUpLine, RiCheckLine, RiCloseLine, RiFileCopyLine, RiFolder3Line,
  RiImageLine, RiLink, RiLoader4Line, RiRefreshLine, RiScissorsCutLine, RiUploadLine, RiDownload2Line,
} from '@remixicon/react';
import { api, collArt, errText, fileExt, shortDate, UNSORTED, type Library, type Pending } from './api';
import { Mark } from './Mark';
import './styles.css';

// idle: just the icon · open: waiting for a paste · drag: image held over it
// fetching: link resolving · preview: ready to save · failed: link had no image
// saved / savefail: the pill shown after Save
type Step = 'idle' | 'open' | 'drag' | 'fetching' | 'preview' | 'failed' | 'saved' | 'savefail';

const SIZES: Record<Step, [number, number]> = {
  idle: [56, 56], open: [360, 326], drag: [360, 326], fetching: [360, 326], preview: [360, 326], failed: [360, 326], saved: [360, 56], savefail: [360, 56],
};

function hostOf(url?: string | null) {
  try { return new URL(String(url)).hostname.replace(/^www\./, ''); } catch { return 'the page'; }
}

function Widget() {
  const [lib, setLib] = React.useState<Library>({ collections: [], widgetHidden: [], items: [], lastCollection: '' });
  const [step, setStep] = React.useState<Step>('idle');
  const [pending, setPending] = React.useState<Pending | null>(null);
  const [linkText, setLinkText] = React.useState('');
  const [fetchHost, setFetchHost] = React.useState('');
  const [failText, setFailText] = React.useState('');
  const [coll, setColl] = React.useState('');
  const [menu, setMenu] = React.useState(false);
  const [naming, setNaming] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [sourceLink, setSourceLink] = React.useState('');
  const [saved, setSaved] = React.useState<{ id: string; to: string } | null>(null);
  const [saveError, setSaveError] = React.useState('');
  const [leaving, setLeaving] = React.useState(false);
  const [grabbing, setGrabbing] = React.useState(false); // star is reading the clipboard
  const [clipEmpty, setClipEmpty] = React.useState(false); // clicked with nothing to paste
  const stepRef = React.useRef(step); stepRef.current = step;
  const resetRef = React.useRef<() => void>(() => {});
  const pendingRef = React.useRef(pending); pendingRef.current = pending;
  const timer = React.useRef<number>();
  const drag = React.useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const saveBtn = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    api.onLibrary(setLib);
    api.getLibrary().then(setLib);
    api.onWidgetOpen(() => { if (stepRef.current === 'idle' || stepRef.current === 'saved' || stepRef.current === 'savefail') setStep('open'); });
    api.onWidgetBlur(() => { if (stepRef.current === 'open') { setMenu(false); resetRef.current(); } });
  }, []);

  React.useLayoutEffect(() => { const [w, h] = SIZES[step]; api.sizeWidget(w, h); }, [step]);
  // Before anything is pasted the pill shows the last collection used.
  React.useEffect(() => {
    if ((step === 'open' || step === 'drag') && !pending) setColl(lib.lastCollection && !lib.widgetHidden.includes(lib.lastCollection) && lib.collections.includes(lib.lastCollection) ? lib.lastCollection : '');
  }, [step, lib.lastCollection]); // eslint-disable-line react-hooks/exhaustive-deps

  const widgetColls = lib.collections.filter((c) => !lib.widgetHidden.includes(c));
  const suggestion = pending?.suggested && lib.collections.includes(pending.suggested) ? pending.suggested : null;

  const pickDefault = (p: Pending | null) => {
    const sug = p?.suggested && lib.collections.includes(p.suggested) ? p.suggested : null;
    const last = lib.lastCollection && widgetColls.includes(lib.lastCollection) ? lib.lastCollection : '';
    setColl(sug || last);
  };

  const discard = () => { if (pendingRef.current) api.discard(pendingRef.current.token); };
  // Shrink back into the star before the window gets small again.
  const reset = () => {
    window.clearTimeout(timer.current);
    discard(); setPending(null); setMenu(false); setNaming(false); setSourceLink(''); setLinkText(''); setClipEmpty(false);
    if (stepRef.current === 'idle') return;
    setLeaving(true);
    timer.current = window.setTimeout(() => { setLeaving(false); setStep('idle'); }, 150);
  };

  resetRef.current = reset;

  const show = (p: Pending) => {
    setPending(p); pickDefault(p); setMenu(false); setNaming(false);
    if (p.kind === 'link' && !p.preview) { setFailText('This page didn\'t share a picture, or it\'s private.'); setStep('failed'); }
    else { setStep('preview'); setTimeout(() => saveBtn.current?.focus(), 30); }
  };

  const takeLink = async (text: string) => {
    discard(); setPending(null); setLinkText(text);
    setFetchHost(hostOf(/^https?:/i.test(text) ? text : `https://${text}`));
    setStep('fetching');
    try { show(await api.pasteLink(text)); }
    catch (e) { setFailText(errText(e)); setStep('failed'); }
  };
  const takeFile = async (file: File | null) => {
    if (!file || !file.type.startsWith('image/')) { setFailText('Only images can be saved here.'); setStep('failed'); return; }
    discard(); setPending(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const name = file.name && !/^image\.\w+$/.test(file.name) ? file.name : null;
      show(await api.pasteImage(bytes, fileExt(file.type), name));
    } catch (e) { setFailText(errText(e)); setStep('failed'); }
  };
  // Clicking the star pastes straight away: whatever is on the clipboard opens
  // ready to save. Only if there's nothing to paste does the empty card show.
  const pasteFromStar = async () => {
    if (grabbing) return;
    setGrabbing(true);
    try {
      const r = await api.pasteClipboard();
      setClipEmpty(false);
      if (r.needsLink) { takeLink(r.needsLink); return; }
      discard(); show(r);
    } catch {
      setClipEmpty(true);
      setStep('open');
    } finally { setGrabbing(false); }
  };

  const fromClipboard = async () => {
    setClipEmpty(false);
    try {
      const r = await api.pasteClipboard();
      if (r.needsLink) return takeLink(r.needsLink);
      discard(); show(r);
    } catch (e) {
      if (/clipboard has no/i.test(errText(e))) { setClipEmpty(true); setStep('open'); return; }
      setFailText(errText(e)); setStep('failed');
    }
  };

  const ready = step === 'preview' || (step === 'failed' && !!pending);
  const save = async () => {
    const p = pendingRef.current;
    if (!p || !(stepRef.current === 'preview' || stepRef.current === 'failed' || stepRef.current === 'savefail')) return;
    try {
      const { item } = await api.save(p.token, coll ? [coll] : [], p.title || '');
      if (p.kind === 'image' && sourceLink.trim()) await api.updateItem(item.id, { url: sourceLink.trim() });
      setPending(null); setSourceLink('');
      setSaved({ id: item.id, to: coll || UNSORTED });
      setStep('saved');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => { if (stepRef.current === 'saved') reset(); }, 2200);
    } catch (e) {
      setSaveError(errText(e)); setStep('savefail');
    }
  };

  const createColl = async () => {
    const n = newName.trim();
    if (!n) return;
    try { const name = await api.addCollection(n, true); setColl(name); setMenu(false); setNaming(false); setNewName(''); }
    catch (e) { setFailText(errText(e)); }
  };

  // paste + keys
  React.useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      if (stepRef.current === 'fetching') return;
      const items = [...(e.clipboardData?.items || [])];
      const img = items.find((i) => i.kind === 'file' && i.type.startsWith('image/'));
      if (img) { e.preventDefault(); takeFile(img.getAsFile()); return; }
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (text) { e.preventDefault(); takeLink(text); }
    };
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const typing = el && el.tagName === 'INPUT';
      if (e.key === 'Escape') {
        if (menu) { setMenu(false); setNaming(false); return; }
        reset(); return;
      }
      if (e.key === 'Enter' && !typing && !menu && (stepRef.current === 'preview' || stepRef.current === 'failed')) { e.preventDefault(); save(); }
    };
    document.addEventListener('paste', onPaste);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('paste', onPaste); document.removeEventListener('keydown', onKey); };
  });

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/'));
    if (f) return takeFile(f);
    const url = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (url) takeLink(url.split('\n')[0].trim());
    else setStep('open');
  };

  // ---------- idle icon (click opens, drag moves) ----------
  if (step === 'idle') {
    return (
      <button
        type='button'
        aria-label='Paste into Pandora'
        aria-busy={grabbing}
        title='Click to paste what you copied · drag to move · right-click for options'
        className='pd-pop-in group flex size-14 items-center justify-center rounded-full border border-[#2E2E2E] bg-[#171717] outline-none hover:border-[#4A4A4A] focus-visible:ring-2 focus-visible:ring-[#335CFF] active:scale-95'
        onPointerDown={(e) => { if (e.button !== 0) return; try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic events */ } drag.current = { x: e.screenX, y: e.screenY, moved: false }; api.moveStart(); }}
        onPointerMove={(e) => {
          const d = drag.current; if (!d) return;
          const dx = e.screenX - d.x, dy = e.screenY - d.y;
          if (!d.moved && Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
          if (d.moved) api.moveBy(dx, dy);
        }}
        onPointerUp={() => {
          const d = drag.current; drag.current = null;
          if (d?.moved) api.moveEnd(); else pasteFromStar();
        }}
        onDragEnter={(e) => { e.preventDefault(); setStep('drag'); }}
        onContextMenu={(e) => { e.preventDefault(); drag.current = null; api.widgetMenu(); }}
      >
        <span className={`flex size-10 items-center justify-center rounded-full bg-white transition-transform duration-300 [transition-timing-function:var(--pd-spring)] ${grabbing ? 'pd-ring scale-90' : 'group-hover:rotate-45 group-hover:scale-105'}`}>
          {grabbing ? <RiLoader4Line className='pd-spin size-[18px] text-[#0F0F0F]' /> : <Mark size={18} color='#0F0F0F' />}
        </span>
      </button>
    );
  }

  if (step === 'saved' && saved) {
    return (
      <div role='status' className={`${leaving ? 'pd-shrink' : 'pd-grow-r'} flex h-14 items-center gap-2.5 rounded-full border border-[rgba(31,193,107,0.35)] bg-[#171717] pl-2.5 pr-2 text-white`}>
        <span className='pd-badge flex size-9 flex-none items-center justify-center rounded-full bg-[#1FC16B]'>
          <svg className='pd-draw' width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='#0F0F0F' strokeWidth='3' strokeLinecap='round' strokeLinejoin='round' aria-hidden><path d='M5 12.5l4.5 4.5L19 7.5' /></svg>
        </span>
        <span className='min-w-0 flex-1 truncate text-[14px] font-semibold'>Saved to {saved.to}</span>
        <button type='button' onClick={() => { api.openGallery(saved.id); reset(); }} className='flex h-9 flex-none items-center gap-1 rounded-full bg-[#262626] px-3.5 text-[13px] font-medium hover:bg-[#333333]'>
          View<RiArrowRightUpLine className='size-3.5' />
        </button>
      </div>
    );
  }

  if (step === 'savefail') {
    return (
      <div role='alert' className={`${leaving ? 'pd-shrink' : 'pd-grow-r'} flex h-14 items-center gap-2.5 rounded-full border border-[rgba(251,55,72,0.45)] bg-[#171717] pl-2.5 pr-2 text-white`}>
        <span className='flex size-9 flex-none items-center justify-center rounded-full bg-[#FB3748] text-[16px] font-bold'>!</span>
        <span className='flex min-w-0 flex-1 flex-col'>
          <span className='text-[14px] font-semibold'>Couldn't save</span>
          <span className='truncate text-[12px] text-[#A3A3A3]' title={saveError}>{saveError || 'Something went wrong'}</span>
        </span>
        <button type='button' onClick={save} className='flex h-9 flex-none items-center rounded-full bg-[#262626] px-3.5 text-[13px] font-medium hover:bg-[#333333]'>Retry</button>
        <button type='button' aria-label='Dismiss' onClick={reset} className='flex size-9 flex-none items-center justify-center rounded-full hover:bg-[#262626]'><RiCloseLine className='size-4 text-[#A3A3A3]' /></button>
      </div>
    );
  }

  // ---------- the card ----------
  const isShot = pending?.kind === 'image';
  const isSuggested = !!suggestion && coll === suggestion && (step === 'preview' || step === 'failed');
  const pillDisabled = step === 'open' || step === 'drag';
  const others = [...widgetColls.filter((c) => c !== suggestion), ...(coll && !widgetColls.includes(coll) && coll !== suggestion ? [coll] : [])];
  const dup = step === 'preview' ? pending?.duplicate : null;

  return (
    <div className={`${leaving ? 'pd-shrink' : 'pd-grow'} flex h-[326px] flex-col gap-2.5 rounded-[22px] border border-[#262626] bg-[#171717] p-2.5 text-white`}>
      <div
        className={`relative flex h-[200px] flex-none items-center justify-center overflow-hidden rounded-[14px] ${step === 'preview' && !isShot ? 'bg-[#1C2433]' : step === 'failed' ? 'bg-[#1C1C1C]' : 'pd-dots bg-[#232323]'}`}
        onDragOver={(e) => { e.preventDefault(); if (stepRef.current === 'open') setStep('drag'); }}
        onDragLeave={() => { if (stepRef.current === 'drag') setStep('open'); }}
        onDrop={onDrop}
      >
        {step === 'open' && (
          <>
            <button type='button' onClick={fromClipboard} className='pd-fade-in absolute inset-0 flex flex-col items-center justify-center gap-2.5 rounded-[14px] border border-dashed border-[#3D3D3D] bg-[#1C1C1C] outline-none focus-visible:border-[#335CFF]'>
              <span className='flex size-10 items-center justify-center rounded-full bg-[#262626]'><RiUploadLine className='size-[18px]' /></span>
              <span className='text-[14px] font-semibold'>{clipEmpty ? 'Nothing copied yet' : 'Paste a link or screenshot'}</span>
              {clipEmpty ? (
                <span className='px-8 text-center text-[12px] leading-[17px] text-[#A3A3A3]'>Snip with <b className='font-medium text-white'>Win Shift S</b> or copy an image or link, then click here, or just drop an image.</span>
              ) : (
                <span className='flex items-center gap-1.5 text-[12px] text-[#8C8C8C]'>
                  <span className='flex h-[22px] items-center rounded-full bg-[#262626] px-2 font-medium text-[#D1D1D1]'>Ctrl V</span>or drop an image
                </span>
              )}
            </button>
            <button type='button' onClick={reset} aria-label='Close' className='absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-[#262626] hover:bg-[#333333]'><RiCloseLine className='size-3.5' /></button>
          </>
        )}

        {step === 'drag' && (
          <div className='pd-fade-in absolute inset-0 flex flex-col items-center justify-center gap-2.5 rounded-[14px] border-2 border-dashed border-[#335CFF] bg-[rgba(51,92,255,0.12)]'>
            <span className='pd-ring flex size-11 items-center justify-center rounded-full bg-[#335CFF]'><RiDownload2Line className='size-5' /></span>
            <span className='text-[14px] font-semibold'>Drop to add to Pandora</span>
            <span className='text-[12px] text-[#97BAFF]'>PNG, JPG, GIF or WebP · one image at a time</span>
          </div>
        )}

        {step === 'fetching' && (
          <>
            <div aria-hidden className='pd-fade-in flex h-[70%] w-[76%] flex-col gap-2 rounded-[10px] bg-[#1F1F1F] p-3'>
              <div className='pd-shimmer h-[9px] w-[38%] rounded-[3px]' />
              <div className='flex flex-1 gap-1.5'><div className='pd-shimmer flex-1 rounded-md' /><div className='pd-shimmer flex-1 rounded-md' /><div className='pd-shimmer flex-1 rounded-md' /></div>
              <div className='pd-shimmer h-11 rounded-md' />
            </div>
            <span role='status' className='absolute bottom-2 left-2 flex h-[26px] max-w-[calc(100%-16px)] items-center gap-2 rounded-full bg-[rgba(15,15,15,0.86)] pl-2 pr-2.5 text-[12px] font-medium'>
              <RiLoader4Line className='pd-spin size-3 flex-none text-[#97BAFF]' />
              <span className='truncate'>Getting the full-size image from {fetchHost}…</span>
            </span>
            <button type='button' onClick={reset} aria-label='Cancel' className='absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-[rgba(15,15,15,0.72)]'><RiCloseLine className='size-3.5' /></button>
          </>
        )}

        {step === 'preview' && pending?.preview && (
          <>
            <img key={pending.token} src={pending.preview} alt='' className='pd-pop-in absolute inset-0 size-full object-contain' />
            <span title={pending.url || undefined} className='absolute bottom-2 left-2 flex h-[26px] max-w-[calc(100%-16px)] items-center gap-1.5 rounded-full bg-[rgba(15,15,15,0.78)] pl-1.5 pr-2.5 text-[12px] font-medium'>
              <span className={`flex size-4 flex-none items-center justify-center rounded-full ${isShot ? 'bg-[#16804A]' : 'bg-[#335CFF]'}`}>
                {isShot ? <RiScissorsCutLine className='size-2.5' /> : <RiLink className='size-2.5' />}
              </span>
              <span className='truncate'>{isShot ? 'Screenshot' : pending.site}{pending.width ? ` · ${pending.width} × ${pending.height}` : ''}</span>
            </span>
            {dup && (
              <div className='pd-drop absolute inset-x-2 top-2 flex items-center gap-2 rounded-xl bg-[rgba(15,15,15,0.88)] px-2.5 py-2 pr-10 text-[12px] font-medium leading-4' style={{ animationDelay: '180ms' }}>
                <span className='flex size-5 flex-none items-center justify-center rounded-full bg-[#335CFF]'><RiFileCopyLine className='size-3' /></span>
                <span className='min-w-0 flex-1'>Already saved on {shortDate(dup.createdAt)}{dup.collections.length ? <>, in <b className='font-semibold'>{dup.collections[0]}</b></> : ''}</span>
              </div>
            )}
            <button type='button' onClick={reset} aria-label='Discard' className='absolute right-2 top-2 z-[1] flex size-7 items-center justify-center rounded-full bg-[rgba(15,15,15,0.72)]'><RiCloseLine className='size-3.5' /></button>
          </>
        )}

        {step === 'failed' && (
          <>
            <div className='pd-pop-in flex flex-col items-center gap-2 px-6 text-center'>
              <span className='flex size-10 items-center justify-center rounded-full bg-[rgba(255,132,71,0.16)]'><RiImageLine className='size-[18px] text-[#FF8447]' /></span>
              <span className='text-[14px] font-semibold'>{pending ? 'Couldn\'t get an image' : 'Couldn\'t read that'}</span>
              <span className='text-[12px] leading-[17px] text-[#A3A3A3]'>
                {failText}{pending ? <> Save the link anyway, or snip it with <b className='font-medium text-white'>Win Shift S</b>.</> : ''}
              </span>
              {linkText && (
                <button type='button' onClick={() => takeLink(linkText)} className='mt-0.5 flex h-7 items-center gap-1.5 rounded-full bg-[#262626] px-3 text-[12px] font-medium hover:bg-[#333333]'>
                  <RiRefreshLine className='size-3' />Try again
                </button>
              )}
            </div>
            <button type='button' onClick={reset} aria-label='Close' className='absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-[#262626]'><RiCloseLine className='size-3.5' /></button>
          </>
        )}

        {menu && (
          <div role='listbox' aria-label='Save to collection' className='pd-pop-in absolute inset-0 z-[3] flex flex-col overflow-hidden rounded-[14px] bg-[#262626] shadow-[0_12px_32px_rgba(0,0,0,0.5)]'>
            <div className='pd-thin min-h-0 flex-1 overflow-y-auto p-1.5'>
              {suggestion && (
                <>
                  <div className='flex h-[22px] items-center gap-1.5 px-2.5 text-[11px] font-medium text-[#A3A3A3]'><Mark size={10} color='#97BAFF' />Suggested</div>
                  <Row name={suggestion} on={coll === suggestion} onPick={() => { setColl(suggestion); setMenu(false); }} />
                </>
              )}
              <div className='flex h-[22px] items-center px-2.5 pt-1 text-[11px] font-medium text-[#A3A3A3]'>Your collections</div>
              {others.map((c) => <Row key={c} name={c} on={coll === c} onPick={() => { setColl(c); setMenu(false); }} />)}
              <Row name={UNSORTED} on={coll === ''} hint='no collection' onPick={() => { setColl(''); setMenu(false); }} />
            </div>
            <div className='flex-none border-t border-[#333333] p-1.5'>
              {naming ? (
                <div className='flex items-center gap-1.5'>
                  <label htmlFor='pw-new' className='sr-only'>New collection name</label>
                  <input
                    id='pw-new' autoFocus value={newName} maxLength={40} placeholder='Name it, e.g. Empty states'
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); createColl(); } }}
                    className='h-9 min-w-0 flex-1 rounded-[10px] border border-[#335CFF] bg-[#1C1C1C] px-3 text-[13px] font-medium outline-none placeholder:text-[#8C8C8C]'
                  />
                  <button type='button' onClick={createColl} disabled={!newName.trim()} className='h-9 flex-none rounded-[10px] bg-white px-3.5 text-[13px] font-semibold text-[#0F0F0F] disabled:bg-[#333333] disabled:text-[#7B7B7B]'>Create</button>
                </div>
              ) : (
                <button type='button' onClick={() => { setNaming(true); setNewName(''); }} className='flex h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-[13px] font-medium hover:bg-[#333333]'>
                  <RiAddLine className='size-4' />New collection…
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className='flex flex-none gap-2'>
        {(step === 'open' || step === 'drag' || (step === 'preview' && isShot)) && (
          <div className='flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full border border-[#2E2E2E] bg-[#1C1C1C] pl-3.5 pr-3'>
            <RiLink className='size-3.5 flex-none text-[#A3A3A3]' />
            <label htmlFor='w-link' className='sr-only'>Where it's from (optional)</label>
            <input id='w-link' value={sourceLink} onChange={(e) => setSourceLink(e.target.value)} placeholder='Link (optional)' className='min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-[#8C8C8C]' />
          </div>
        )}
        <button
          type='button' disabled={pillDisabled} onClick={() => { setMenu(!menu); setNaming(false); }}
          aria-haspopup='listbox' aria-expanded={menu}
          title={isSuggested ? 'Suggested by Pandora — click to change' : pillDisabled ? 'Last used collection' : 'Collection'}
          className={`flex h-10 items-center gap-2 rounded-full border pl-3.5 pr-3 text-[14px] font-medium disabled:opacity-50 ${
            (step === 'open' || step === 'drag' || (step === 'preview' && isShot)) ? 'w-[168px] flex-none' : 'min-w-0 flex-1'
          } ${menu ? 'border-[#4A4A4A] bg-[#262626]' : isSuggested ? 'border-[rgba(151,186,255,0.35)] bg-[#1C1C1C]' : 'border-[#2E2E2E] bg-[#1C1C1C]'}`}
        >
          {isSuggested ? <Mark size={14} color='#97BAFF' /> : <RiFolder3Line className='size-3.5 flex-none text-[#A3A3A3]' />}
          <span className='min-w-0 flex-1 truncate text-left'>{coll || UNSORTED}</span>
          <RiArrowDownSLine className={`size-3.5 flex-none text-[#A3A3A3] transition-transform ${menu ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {dup ? (
        <div className='flex flex-none gap-2'>
          <button type='button' onClick={() => { api.openGallery(dup.id); reset(); }} className='flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-[#3D3D3D] text-[14px] font-semibold hover:bg-[#1F1F1F]'>
            View existing<RiArrowRightUpLine className='size-3.5' />
          </button>
          <button type='button' ref={saveBtn} onClick={save} className='flex h-11 flex-1 items-center justify-center rounded-full bg-[#16804A] text-[14px] font-semibold hover:bg-[#13703F]'>Save again</button>
        </div>
      ) : (
        <button
          type='button' ref={saveBtn} onClick={save} disabled={!ready}
          className='pd-press flex h-11 flex-none items-center justify-center gap-2 rounded-full bg-[#16804A] text-[14px] font-semibold text-white hover:bg-[#13703F] disabled:cursor-not-allowed disabled:bg-[#262626] disabled:text-[#7B7B7B]'
        >
          {step === 'fetching' ? 'Fetching…' : step === 'failed' && pending ? 'Save link only' : 'Save'}
          <span className='flex h-5 items-center rounded-full bg-white/[0.18] px-1.5 text-[11px] font-medium'>Enter</span>
        </button>
      )}
    </div>
  );
}

function Row({ name, on, hint, onPick }: { name: string; on: boolean; hint?: string; onPick: () => void }) {
  return (
    <button type='button' role='option' aria-selected={on} onClick={onPick}
      className={`flex h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-[13px] hover:bg-[#333333] ${on ? 'bg-[#333333] font-semibold' : 'font-medium'}`}>
      <span aria-hidden className='size-4 flex-none rounded' style={{ background: collArt(name) }} />
      <span className='min-w-0 flex-1 truncate text-left'>{name}</span>
      {hint && <span className='flex-none text-[12px] font-normal text-[#8C8C8C]'>{hint}</span>}
      {on && <RiCheckLine className='size-3.5 flex-none' />}
    </button>
  );
}

createRoot(document.getElementById('root')!).render(<Widget />);
