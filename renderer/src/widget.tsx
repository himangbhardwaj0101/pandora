import './theme';
import { os } from './os';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { installGlide } from './glide';
import {
  AddIcon, ChevronDownIcon, ArrowUpRightIcon, CheckIcon, CloseIcon, CopyIcon, FolderIcon,
  ImageIcon, LinkIcon, NoteIcon, RetryIcon, SnipIcon, UploadIcon, DropIcon, GridIcon, PaletteIcon, PinTopIcon, HideIcon, MinimizeIcon, QuitIcon, PadlockIcon, UndoIcon, DeleteIcon, ResetPositionIcon,
  SoundIcon, TagIcon, VideoIcon,
} from './icons';
import { said, useKeys } from './keymap';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Kbd } from '@/components/ui/kbd';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Switch, SwitchLook } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { api, collDot, currentColl, errText, fileExt, homeOf, labelOf, shortDate, takeLibrary, takes, UNSORTED, type Library, type Item, type Pending } from './api';
import { CollTile } from './CollectionPicker';
import { BubbleTags, TagPicker } from './BubbleTags';
import { ButtonCount } from './tag';
import { Mark } from './Mark';
import { askHeight, ASK_W, MaskAsk } from './MaskAsk';
import { askAbout, maskText, describe, type Part } from './secrets';
import { plainWords } from './notes';
import { HeatLogo } from './HeatLogo';
import { HeatTick, HeatCross } from './HeatIcons';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { spring, soft, quick, inner, morphOpen, morphClose, morphSwap } from './motion';
import './styles.css';

const looksLikeLink = (t: string) => !/\s/.test(t.trim()) && /^(https?:\/\/|www\.)|^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/|$)/i.test(t.trim());
const savedNote = (p: Pending) => p.kind === 'note' ? (p.sensitive?.length ? 'Note · masked' : 'Note')
  : p.media ? (p.media === 'video' ? 'Video' : 'Sound') : p.kind === 'image' ? 'Screenshot' : p.preview ? (p.site || (p.url ? new URL(p.url).hostname.replace(/^www\./, '') : 'Link')) : 'Link only · no picture found';
import './autotitle';
import { announce } from './announce';
import { DropSave, tagOf, type DropRun } from './DropSave';
import { Kyma } from './kyma';
import { SoundFace } from './MediaPieces';
import { batchName, clock, copiedFiles, fileKind, KEEPS, keeps, letGo, take } from './media';
import { warmUp } from './warm';
import { Shimmer } from './kit';

// idle: just the icon · open: waiting for a paste · drag: image held over it
// fetching: link resolving · preview: ready to save · failed: link had no image
// saved / savefail: the pill shown after Save
// quick: the star is saving what was copied · dupe: that was saved before
// empty: nothing copied · move: picking another collection for what was just saved
// tag: tags for what was just saved
// mask: what was just saved holds something private
// menu: right-click on the resting star
// unlock: a board lets clicks through, so Bubble rests as the way back to it
type Step = 'idle' | 'mini' | 'open' | 'drag' | 'fetching' | 'preview' | 'failed' | 'saved' | 'savefail' | 'quick' | 'dropping' | 'dupe' | 'empty' | 'undone' | 'move' | 'tag' | 'mask' | 'menu' | 'unlock';

const SIZES: Record<Step, [number, number]> = {
  idle: [56, 56], mini: [22, 56], open: [360, 326], drag: [360, 326], fetching: [360, 326], preview: [360, 326], failed: [360, 326], saved: [392, 56], savefail: [392, 56],
  quick: [392, 56], dropping: [392, 56], dupe: [392, 56], empty: [392, 56], undone: [392, 56], move: [360, 300], tag: [360, 300], mask: [ASK_W, 184], menu: [264, 318], unlock: [252, 56],
};

const PILLS: Step[] = ['saved', 'savefail', 'quick', 'dropping', 'dupe', 'empty', 'undone', 'unlock'];
const CARD: Step[] = ['open', 'drag', 'fetching', 'preview', 'failed'];
const radiusOf = (s: Step) => (s === 'mini' ? 11 : s === 'idle' || PILLS.includes(s) ? 28 : 24);
// Which shape is on screen. Steps that share a key keep the same content
// mounted (the card stays put while its inside changes).
// The drop pill hands over to the saved pill in place: same spot, same card, no fade between.
const shapeOf = (s: Step) => (CARD.includes(s) ? 'card' : s === 'dropping' ? 'saved' : s);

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
  const [tags, setTags] = React.useState<string[]>([]);
  const [tagging, setTagging] = React.useState(false); // the tags are open over the picture
  const [naming, setNaming] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [sourceLink, setSourceLink] = React.useState('');
  type Saved = { id: string; ids: string[]; to: string; thumb: string | null; kind: 'image' | 'link' | 'note' | 'video' | 'sound'; note: string; count?: number; tags?: string[] };
  const [saved, setSaved] = React.useState<Saved | null>(null);
  const [quickNote, setQuickNote] = React.useState('');
  // something dropped on the P: the drop pill (DropSave) shows it going in
  const [dropRun, setDropRun] = React.useState<DropRun | null>(null);
  const dropAt = React.useRef(0);
  const dropUrls = React.useRef<string[]>([]);
  const [saveError, setSaveError] = React.useState('');
  const [leaving, setLeaving] = React.useState(false);
  const [grabbing, setGrabbing] = React.useState(false); // star is reading the clipboard
  const [hot, setHot] = React.useState(false); // something is being dragged over the star
  const [bar, setBar] = React.useState({ ms: 0, at: 0 }); // the saved pill's countdown line
  const [clipEmpty, setClipEmpty] = React.useState(false); // clicked with nothing to paste
  const [onTop, setOnTop] = React.useState(true);
  const [locked, setLocked] = React.useState(false); // star can't be dragged
  const lockedRef = React.useRef(locked); lockedRef.current = locked;
  // Where the widget rests: the star, or a slim tab when minimized.
  const restRef = React.useRef<'idle' | 'mini'>('idle');
  const boardsRef = React.useRef(false); // some board lets clicks through
  // Off in Settings: no star in the corner; the card still opens with the shortcut and goes away after.
  const cornerRef = React.useRef(true);
  const finish = (next: 'saved' | 'savefail', then?: () => void) => { setStep(next); then?.(); };
  const kmap = useKeys();
  const stepRef = React.useRef(step); stepRef.current = step;
  // Screen readers: say what a pill says when it appears (its words, not its buttons).
  React.useEffect(() => {
    const id = window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>('[data-pd-pill]');
      if (!el) return;
      const words = [...el.querySelectorAll<HTMLElement>('.flex-col > span, :scope > span.truncate, :scope > .truncate')].map((x) => x.textContent || '').filter(Boolean);
      announce((words.length ? words : [el.textContent || '']).join('. '), el.dataset.pdPill === 'alert');
    }, 120);
    return () => window.clearTimeout(id);
  }, [step]);
  const resetRef = React.useRef<() => void>(() => {});
  const [noCopy, setNoCopy] = React.useState(false); // Alt C found nothing to copy
  const quickRef = React.useRef<() => void>(() => {});
  const pendingRef = React.useRef(pending); pendingRef.current = pending;
  const timer = React.useRef<number | undefined>(undefined);
  const drag = React.useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const saveBtn = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    api.onLibrary((l) => { if (!('patch' in l)) setLib(takeLibrary(l)); }); // main always sends this window a whole (small) one
    api.getLibrary().then((l) => setLib(takeLibrary(l)));
    api.getOnTop().then(setOnTop);
    api.getSettings().then((st) => {
      setLocked(!!st.widgetLocked); cornerRef.current = st.helper !== 'none' && st.widgetCorner !== false;
      if (st.widgetMini) { restRef.current = 'mini'; if (stepRef.current === 'idle') setStep('mini'); }
    }).catch(() => {});
    const onBoards = (n: number) => { boardsRef.current = n > 0; if (n > 0 && ['idle', 'mini'].includes(stepRef.current)) setStep('unlock'); else if (!n && stepRef.current === 'unlock') setStep(restRef.current); };
    void api.boards.locked().then(onBoards, () => {}); api.boards.onLocked(onBoards); // for as long as this window lives
    api.onCorner((on) => { cornerRef.current = on; });
    // Settings in the gallery can switch the lock while the star is up.
    const onFocus = () => api.getSettings().then((st) => { setLocked(!!st.widgetLocked); cornerRef.current = st.helper !== 'none' && st.widgetCorner !== false; }).catch(() => {});
    window.addEventListener('focus', onFocus);
    api.onWidgetOpen(() => { if (['idle', 'mini', 'unlock', 'saved', 'savefail', 'dupe', 'empty'].includes(stepRef.current)) setStep('open'); });
    api.onWidgetQuick(() => { setNoCopy(false); quickRef.current(); });
    api.onWidgetCopied((ok) => { if (!ok && ['idle', 'mini', 'saved', 'dupe', 'empty', 'undone'].includes(stepRef.current)) { setNoCopy(true); setStep('empty'); window.setTimeout(() => { if (stepRef.current === 'empty') resetRef.current(); setNoCopy(false); }, 2600); } });
    api.onWidgetBlur(() => { if (['open', 'move', 'tag', 'empty', 'menu'].includes(stepRef.current)) { setMenu(false); resetRef.current(); } });
  }, []);

  // The window can't animate its size, so it grows to fit before the shape
  // morphs bigger, and only shrinks once the shape has finished getting smaller.
  const win = React.useRef<[number, number]>(SIZES.idle);
  React.useLayoutEffect(() => {
    const [w, h] = sizeNow.current(step);
    const [cw, ch] = win.current;
    if (w > cw || h > ch) { win.current = [Math.max(w, cw), Math.max(h, ch)]; api.growWidget(...win.current); }
  }, [step]);
  React.useEffect(() => {
    if ((step === 'idle' || step === 'mini') && !cornerRef.current) { const t = window.setTimeout(() => { if (!cornerRef.current && (stepRef.current === 'idle' || stepRef.current === 'mini')) api.hideWidget(); }, 450); return () => window.clearTimeout(t); }
  }, [step]);
  const minimize = (on: boolean) => { restRef.current = on ? 'mini' : 'idle'; api.setSetting('widgetMini', on).catch(() => {}); setStep(restRef.current); };
  const settle = () => {
    const [w, h] = sizeNow.current(stepRef.current);
    if (w !== win.current[0] || h !== win.current[1]) { win.current = [w, h]; api.sizeWidget(w, h); }
  };
  // Before anything is pasted the pill shows the last collection used.
  React.useEffect(() => {
    if ((step === 'open' || step === 'drag') && !pending) setColl(currentColl() || (lib.lastCollection && widgetColls.includes(lib.lastCollection) ? lib.lastCollection : ''));
  }, [step, lib.lastCollection, lib.current?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const widgetColls = lib.collections.filter((c) => !lib.widgetHidden.includes(c) && takes(c));
  const suggestion = pending?.suggested && lib.collections.includes(pending.suggested) ? pending.suggested : null;

  const pickDefault = (p: Pending | null) => {
    const sug = p?.suggested && lib.collections.includes(p.suggested) ? p.suggested : null;
    const last = lib.lastCollection && widgetColls.includes(lib.lastCollection) ? lib.lastCollection : '';
    setColl(currentColl() || sug || last); // Collect here comes before a guess
  };

  const discard = () => { if (pendingRef.current) api.discard(pendingRef.current.token); };
  // Shrink back into the star before the window gets small again.
  // The saved pill shows a line running out, then shrinks back into the star.
  const armSaved = (ms: number) => {
    window.clearTimeout(timer.current);
    setBar({ ms, at: Date.now() });
    timer.current = window.setTimeout(() => { if (stepRef.current === 'saved') reset(); }, ms);
  };
  const armUndone = () => {
    window.clearTimeout(timer.current);
    setBar({ ms: 4000, at: Date.now() });
    timer.current = window.setTimeout(() => { if (stepRef.current === 'undone') reset(); }, 4000);
  };
  const viaPaste = React.useRef(false); // the last save came from pasting on the P (its wave starts at the top edge)
  const reset = () => {
    viaPaste.current = false;
    window.clearTimeout(timer.current);
    discard(); setPending(null); setMenu(false); setTagging(false); setTags([]); setNaming(false); setSourceLink(''); setLinkText(''); setClipEmpty(false);
    const rest = boardsRef.current ? 'unlock' : restRef.current;
    if (stepRef.current === rest) return;
    setLeaving(false); setStep(rest);
  };

  resetRef.current = reset;
  // Alt V from any app: the same as clicking Pyxis. With the card open, what was copied goes into the card.
  quickRef.current = () => { if (['open', 'drag', 'preview', 'failed'].includes(stepRef.current)) fromClipboard(); else if (stepRef.current !== 'fetching' && stepRef.current !== 'dropping') { window.clearTimeout(timer.current); pasteFromStar(); } };

  // Every note pill shrinks back on its own (Already saved, Nothing to save, Couldn't save), like Saved does.
  // While the pointer is on Pyxis it waits, so Save again or Try again can still be pressed.
  const overRef = React.useRef(false);
  React.useEffect(() => {
    const on = () => { overRef.current = true; }; const off = () => { overRef.current = false; };
    document.documentElement.addEventListener('pointerenter', on); document.documentElement.addEventListener('pointerleave', off);
    return () => { document.documentElement.removeEventListener('pointerenter', on); document.documentElement.removeEventListener('pointerleave', off); };
  }, []);
  React.useEffect(() => {
    const ms = ({ dupe: 6000, empty: 4000, savefail: 7000 } as Partial<Record<Step, number>>)[step];
    if (!ms) return;
    let t = 0;
    const wait = (n: number) => { t = window.setTimeout(() => { if (overRef.current) wait(1500); else if (stepRef.current === step) reset(); }, n); };
    wait(ms);
    return () => window.clearTimeout(t);
  }, [step]);

  const show = (p: Pending) => {
    setPending(p); pickDefault(p); setMenu(false); setTagging(false); setTags([]); setNaming(false);
    if (p.kind === 'note') { setStep('preview'); setTimeout(() => saveBtn.current?.focus(), 30); return; }
    if (p.kind === 'link' && !p.preview) { setFailText('This page didn\'t share a picture, or it\'s private.'); setStep('failed'); }
    else { setStep('preview'); setTimeout(() => saveBtn.current?.focus(), 30); }
  };

  // Text that isn't a link becomes a note. Anything that looks private is saved masked (it can be shown again in the gallery).
  const takeText = async (text: string) => {
    discard(); setPending(null);
    try { show(await api.pasteText(text)); }
    catch (e) { setFailText(errText(e)); setStep('failed'); }
  };
  const takeLink = async (text: string) => {
    if (!looksLikeLink(text)) { takeText(text); return; }
    discard(); setPending(null); setLinkText(text);
    setFetchHost(hostOf(/^https?:/i.test(text) ? text : `https://${text}`));
    setStep('fetching');
    try { show(await api.pasteLink(text)); }
    catch (e) { setFailText(errText(e)); setStep('failed'); }
  };
  const takeFile = async (file: File | null) => {
    if (!file || !keeps(file)) { setFailText(KEEPS); setStep('failed'); return; }
    discard(); setPending(null);
    try {
      show(await take(file));
    } catch (e) { setFailText(errText(e)); setStep('failed'); }
  };
  // Clicking the star saves what you copied straight away, into the suggested
  // (or last used) collection, and shows a small pill. No card opens: the pill
  // lets you change the collection or open it. A repeat asks first.
  const autoColl = (p: Pending) => {
    const sug = p.suggested && lib.collections.includes(p.suggested) ? p.suggested : null;
    const last = lib.lastCollection && widgetColls.includes(lib.lastCollection) ? lib.lastCollection : '';
    return currentColl() || sug || last;
  };
  const commit = async (p: Pending, to: string, land?: (to: string) => Promise<void>) => {
    try {
      const { item } = await api.save(p.token, to ? [to] : [], p.title || '', undefined, tags);
      if (land) await land(to || UNSORTED);
      setPending(null);
      setSaved({
        id: item.id, ids: [item.id], to: to || UNSORTED, thumb: p.preview, kind: p.media || p.kind,
        note: savedNote(p), tags,
      });
      if (!askMask(item)) finish('saved', () => armSaved(6000));
    } catch (e) { setSaveError(errText(e)); finish('savefail'); }
  };
  const pasteFromStar = async () => {
    if (grabbing) return;
    setGrabbing(true);
    viaPaste.current = true;
    try {
      const many = await copiedFiles();
      if (many.length) { await takeFiles(many); return; }
      let r: Pending & { needsLink?: string; needsText?: string };
      try { r = await api.pasteClipboard(); } catch { setStep('empty'); return; }
      discard();
      if (r.needsLink) {
        setQuickNote(`Getting the picture from ${hostOf(/^https?:/i.test(r.needsLink) ? r.needsLink : `https://${r.needsLink}`)}…`);
        setStep('quick');
        try { r = await api.pasteLink(r.needsLink); } catch (e) { setSaveError(errText(e)); setPending(null); finish('savefail'); return; }
      } else if (r.needsText) {
        try { r = await api.pasteText(r.needsText); } catch (e) { setSaveError(errText(e)); setPending(null); finish('savefail'); return; }
      }
      setPending(r);
      const to = autoColl(r); setColl(to);
      if (r.duplicate) { setStep('dupe'); return; }
      setQuickNote('Saving…'); setStep('quick');
      await commit(r, to);
    } finally { setGrabbing(false); }
  };
  // Files or a link dropped straight onto the resting star save at once,
  // like clicking it: no card opens. Several images → "Saved 4 to UI".
  // Dropping on the P: it opens into a pill, the dropped thing falls in as a
  // little card, the pill fills as it saves, embers, then the usual saved pill.
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pause = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
  const freeDropUrls = () => { dropUrls.current.forEach((u) => URL.revokeObjectURL(u)); dropUrls.current = []; };
  const startDrop = (files: File[], link?: string) => {
    freeDropUrls();
    const pics = files.filter((f) => fileKind(f) === 'image'), thumbs = pics.slice(0, 3).map((f) => URL.createObjectURL(f)), what = link || pics.length ? undefined : fileKind(files[0]) as 'video' | 'sound';
    dropUrls.current = thumbs;
    const key = Date.now();
    setDropRun({ key, what, phase: 'catch', kind: link ? 'link' : 'image', thumbs, tag: link ? 'LINK' : tagOf(files[0]), total: link ? 1 : files.length, done: 0,
      title: 'Into the box…', sub: link ? `Getting the picture from ${hostOf(link)}` : undefined });
    setStep('dropping');
    dropAt.current = performance.now();
    window.setTimeout(() => setDropRun((d) => d && d.key === key && d.phase === 'catch' ? { ...d, phase: 'carry' } : d), calm() ? 0 : 380);
  };
  const landDrop = async (n: number, to: string) => {
    if (calm()) return;
    const wait = 900 - (performance.now() - dropAt.current);
    if (wait > 0) await pause(wait);
    setDropRun((d) => d && { ...d, phase: 'done', done: n, title: n > 1 ? `${n} saved` : 'Saved', sub: labelOf(to) });
    await pause(720); // the fill completes and the embers rise, then the saved pill takes over
  };
  const dropOnStar = async (e: React.DragEvent) => {
    e.preventDefault(); setHot(false);
    const files = [...e.dataTransfer.files].filter(keeps);
    const html = e.dataTransfer.getData('text/html');
    const imgUrl = /<img[^>]+src=["'](https?:[^"']+)["']/i.exec(html)?.[1];
    const url = imgUrl || (e.dataTransfer.getData('text/uri-list') || '').split('\n').find((l) => l && !l.startsWith('#'))?.trim() || '';
    if (!files.length && !url) { setStep(e.dataTransfer.files.length ? 'savefail' : 'empty'); if (e.dataTransfer.files.length) setSaveError(KEEPS); return; }
    if (grabbing) return;
    setGrabbing(true);
    try {
      if (!files.length) {
        startDrop([], url);
        const r = await api.pasteLink(url); setPending(r);
        const to = autoColl(r); setColl(to);
        if (r.duplicate) { setStep('dupe'); return; }
        await commit(r, to, (where) => landDrop(1, where)); return;
      }
      await takeFiles(files);
    } catch (err) { setSaveError(errText(err)); finish('savefail'); }
    finally { setGrabbing(false); window.setTimeout(freeDropUrls, 1500); }
  };
  // Pictures copied as files, several at once too.
  const stopDrop = React.useRef(false);
  const takeFiles = async (files: File[]) => {
    try {
      startDrop(files); stopDrop.current = false;
      let first: { id: string; preview: string | null } | null = null, note = ''; const ids: string[] = []; let n = 0; let skipped = 0; let to: string | null = null;
      for (const f of files) {
        setDropRun((d) => d && { ...d, done: n + skipped, sub: f.name || undefined });
        // visual tests hold the pill mid-fill to photograph it
        while (n + skipped > 0 && (window as { __pdHoldDrop?: boolean }).__pdHoldDrop) await pause(150);
        const p = await take(f);
        if (p.duplicate) {
          // one that's already saved: the red Already saved pill (with Save again), not Couldn't save
          if (files.length === 1) { setDropRun(null); setPending(p); setColl(autoColl(p)); setStep('dupe'); return; }
          letGo(f); skipped++; continue;
        }
        if (to === null) to = autoColl(p);
        const { item } = await api.save(p.token, to ? [to] : [], p.title || '');
        if (!first) { first = { id: item.id, preview: p.preview }; note = savedNote(p); }
        ids.push(item.id);
        n++;
        if (stopDrop.current) break;
      }
      // The cross takes the whole batch back, and only that.
      if (stopDrop.current) { for (const id of ids) await api.deleteItem(id); if (ids.length) await api.deleteForever(ids); setDropRun(null); setSaved(null); setStep('idle'); return; }
      if (!first) { setSaveError(skipped > 1 ? `All ${skipped} were already saved` : 'That is already saved'); finish('savefail'); return; }
      await landDrop(n, to || UNSORTED);
      setSaved({ id: first.id, ids, to: to || UNSORTED, thumb: first.preview, kind: fileKind(files[0]) || 'image', count: n,
        note: n > 1 ? `${batchName(files.slice(0, n))}${skipped ? ` · ${skipped} already saved, skipped` : ''}` : skipped ? `${skipped} already saved, skipped` : note });
      finish('saved', () => armSaved(6000));
    } catch (err) { setSaveError(errText(err)); finish('savefail'); }
    finally { window.setTimeout(freeDropUrls, 1500); }
  };
  const moveTo = async (c: string) => {
    if (!saved) return;
    try { for (const id of saved.ids) await api.updateItem(id, { collections: c ? [c] : [] }); setSaved({ ...saved, to: c || UNSORTED }); }
    catch (e) { setSaveError(errText(e)); }
    setStep('saved'); armSaved(2200);
  };

  const tagSaved = async (next: string[]) => {
    if (!saved) return;
    const had = saved.tags || [];
    setSaved({ ...saved, tags: next });
    try { await api.tagItems(saved.ids, { add: next.filter((t) => !had.includes(t)), remove: had.filter((t) => !next.includes(t)) }); }
    catch (e) { setSaveError(errText(e)); setStep('savefail'); }
  };

  // Undo a save: it goes to Trash (so it can still come back), and the pill
  // offers Put back for a few seconds.
  const undoSave = async () => {
    if (!saved) return;
    window.clearTimeout(timer.current);
    try { for (const id of saved.ids) await api.deleteItem(id); setStep('undone'); armUndone(); }
    catch (e) { setSaveError(errText(e)); setStep('savefail'); }
  };
  const putBack = async () => {
    if (!saved) return;
    window.clearTimeout(timer.current);
    try { await api.restoreFromTrash(saved.ids); setStep('saved'); armSaved(2200); }
    catch (e) { setSaveError(errText(e)); setStep('savefail'); }
  };

  const fromClipboard = async () => {
    setClipEmpty(false);
    try {
      const many = await copiedFiles();
      if (many.length > 1) { await takeFiles(many); return; }
      if (many.length) { await takeFile(many[0]); return; }
      const r = await api.pasteClipboard();
      if (r.needsLink) return takeLink(r.needsLink);
      if (r.needsText) return takeText(r.needsText);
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
      const { item } = await api.save(p.token, coll ? [coll] : [], p.title || '', undefined, tags);
      if (p.kind === 'image' && sourceLink.trim()) await api.updateItem(item.id, { url: sourceLink.trim() });
      setPending(null); setSourceLink('');
      setSaved({ id: item.id, ids: [item.id], to: coll || UNSORTED, thumb: p.preview, kind: p.media || p.kind, note: savedNote(p), tags });
      if (!askMask(item)) { setStep('saved'); armSaved(2200); }
    } catch (e) {
      setSaveError(errText(e)); setStep('savefail');
    }
  };

  // Something private in it: Bubble opens into the popover first, and the saved pill comes after.
  const [asking, setAsking] = React.useState<{ it: Item; ask: Part[] } | null>(null);
  const sizeOf = (s: Step): [number, number] => (s === 'mask' && asking ? [ASK_W, askHeight(asking.ask, asking.it.kind !== 'note')] : SIZES[s]);
  const sizeNow = React.useRef(sizeOf); sizeNow.current = sizeOf;
  const askMask = (it: Item) => { const ask = askAbout(it); if (!ask.length) return false; window.clearTimeout(timer.current); setAsking({ it, ask }); setStep('mask'); return true; };
  const foundRef = React.useRef<(it: Item) => void>(() => {});
  const found = React.useRef<Item | null>(null); // read while the picture was still dropping in: said right after
  foundRef.current = (it) => {
    if (!['idle', 'mini', 'saved'].includes(stepRef.current)) { found.current = it; return; }
    found.current = null;
    if (stepRef.current !== 'saved' || saved?.id !== it.id) setSaved({ id: it.id, ids: [it.id], to: it.collections[0] || UNSORTED, thumb: null, kind: it.media || it.kind, note: 'Masked', tags: it.tags });
    askMask(it);
  };
  React.useEffect(() => { api.onMaskFound?.((it) => foundRef.current(it)); }, []);
  React.useEffect(() => { if (found.current && ['idle', 'mini', 'saved'].includes(step)) foundRef.current(found.current); }, [step]);

  const createColl = async () => {
    const n = newName.trim();
    if (!n) return;
    try { const name = await api.addCollection(n, true); setColl(name); setMenu(false); setNaming(false); setNewName(''); }
    catch (e) { setFailText(errText(e)); }
  };

  // paste + keys
  React.useEffect(() => {
    // Ctrl V takes a picture wherever focus is, the link field included. Text pasted into
    // the field stays there (Save link sends it); anywhere else a link is taken at once.
    const onPaste = (e: ClipboardEvent) => {
      if (stepRef.current === 'fetching') return;
      const el = document.activeElement as HTMLElement | null;
      const inField = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
      const items = [...(e.clipboardData?.items || [])];
      const pics = items.filter((i) => i.kind === 'file').flatMap((i) => i.getAsFile() || []).filter(keeps);
      if (pics.length > 1) { e.preventDefault(); void takeFiles(pics); return; }
      if (pics.length) { e.preventDefault(); takeFile(pics[0]); return; }
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (text) { if (!inField) { e.preventDefault(); takeLink(text); } return; }
      // no file and no text: the picture may be a bitmap only main can read
      e.preventDefault();
      api.clipboardImage().then((b) => { if (b) takeFile(new File([b], 'image.png', { type: 'image/png' })); }, () => {});
    };
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const typing = el && el.tagName === 'INPUT';
      if (e.key === 'Escape') {
        if (menu || tagging) { setMenu(false); setTagging(false); setNaming(false); return; }
        reset(); return;
      }
      if (e.key === 'Enter' && !typing && !menu && !tagging && (stepRef.current === 'preview' || stepRef.current === 'failed')) { e.preventDefault(); save(); }
    };
    document.addEventListener('paste', onPaste);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('paste', onPaste); document.removeEventListener('keydown', onKey); };
  });

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = [...e.dataTransfer.files].find(keeps);
    if (f) return takeFile(f);
    if (e.dataTransfer.files.length) return takeFile(e.dataTransfer.files[0]); // says what it does keep
    const url = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (url) takeLink(url.split('\n')[0].trim());
    else setStep('open');
  };

  const view = ((): React.ReactNode => {
  // ---------- minimized: a slim tab in the corner; click brings the star back ----------
  if (step === 'mini') {
    return (
      <button type='button' aria-label='Bring Bubble back' title='Bring Bubble back · right-click for options · drop files here to save'
        className={`group flex h-14 w-[22px] items-center justify-center outline-none focus-visible:bg-foreground/10 ${hot ? 'bg-foreground/10' : ''}`}
        onClick={() => minimize(false)}
        onContextMenu={(e) => { e.preventDefault(); setStep('menu'); }}
        onDragEnter={(e) => { e.preventDefault(); setHot(true); }}
        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
        onDragLeave={() => setHot(false)}
        onDrop={dropOnStar}>
        <span className='pd-heat h-7 w-1 rounded-full opacity-80 transition-[height,opacity] duration-200 group-hover:h-9 group-hover:opacity-100' />
      </button>
    );
  }

  // ---------- idle icon (click opens, drag moves) ----------
  if (step === 'idle') {
    return (
      <motion.button
        type='button'
        aria-label={currentColl() ? `Paste into Pandora, collecting into ${labelOf(currentColl()!)}` : 'Paste into Pandora'}
        whileTap={{ scale: 0.86 }}
        animate={{ scale: hot ? 1.14 : 1 }}
        transition={spring}
        aria-busy={grabbing}
        title={currentColl() ? `Collecting into ${labelOf(currentColl()!)} · click to paste what you copied` : locked ? 'Click to paste what you copied · right-click for options' : 'Click to paste what you copied · drag to move · right-click for options'}
        className={`group relative flex size-14 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${hot ? 'pd-heat-field' : ''}`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
          drag.current = { x: e.screenX, y: e.screenY, moved: false };
          if (!lockedRef.current) api.moveStart();
        }}
        onPointerMove={(e) => {
          const d = drag.current; if (!d || lockedRef.current) return;
          const dx = e.screenX - d.x, dy = e.screenY - d.y;
          if (!d.moved && Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
          if (d.moved) api.moveBy(dx, dy);
        }}
        onPointerUp={(e) => {
          // Only a plain left click saves. A right-click opens the menu and nothing else.
          const d = drag.current; drag.current = null;
          if (e.button !== 0 || !d) return;
          if (d.moved) api.moveEnd(); else pasteFromStar();
        }}
        onPointerCancel={() => { if (drag.current?.moved) api.moveEnd(); drag.current = null; }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pasteFromStar(); } }}
        onDragEnter={(e) => { e.preventDefault(); setHot(true); }}
        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
        onDragLeave={() => setHot(false)}
        onDrop={dropOnStar}
        onContextMenu={(e) => { e.preventDefault(); drag.current = null; setStep('menu'); }}
      >
        {/* Collect here is on: a ring in its collection's colour */}
        {currentColl() && <span aria-hidden data-collecting='' className='pd-pop-in pointer-events-none absolute inset-[3px] rounded-full p-[3px] [mask:linear-gradient(#000_0_0)_content-box_exclude,linear-gradient(#000_0_0)]' style={{ background: collDot(currentColl()!) }} />}
        {grabbing ? (
          <span className='pd-heat-spinner flex size-10 items-center justify-center rounded-full'><HeatLogo size={24} busy /></span>
        ) : (
          <span className='flex transition-[transform,filter] duration-300 [transition-timing-function:var(--pd-spring)] group-hover:scale-110 group-hover:brightness-125'><HeatLogo size={32} /></span>
        )}
      </motion.button>
    );
  }

  const pill = (tone: string, role: 'status' | 'alert', children: React.ReactNode) => {
    // Kyma, the wave, crosses the pill when something was added (or wasn't): see kyma.tsx
    const outcome = step === 'saved' ? 'saved' : step === 'dupe' ? 'dupe' : step === 'savefail' ? 'fail' : null;
    // Where the wave starts: pasting on the P = top edge, In the box = left edge, Already saved = the thumbnail
    const from = step === 'dupe' ? 'thumb' : step === 'saved' && viaPaste.current ? 'top' : 'left';
    if (!outcome) return <div data-pd-pill={role} data-tone={tone} className='relative flex h-14 w-[min(392px,100vw)] items-center gap-2.5 pl-2 pr-2'>{children}</div>;
    return (
      <div data-pd-pill={role} data-tone={tone} className='relative h-14 w-[min(392px,100vw)]'>
        <Kyma key={step} play outcome={outcome} from={from} className='size-full rounded-full bg-card' row='relative flex h-14 items-center gap-2.5 pl-2 pr-2'>{children}</Kyma>
      </div>
    );
  };

  if (step === 'menu') {
    // 24px shape, 6px inside: rows are 18px (concentric)
    const item = 'flex h-9 w-full items-center gap-2.5 rounded-2xl px-2.5 text-sm outline-none hover:bg-foreground/10 focus-visible:bg-foreground/10';
    return (
      <div role='menu' aria-label='Pandora' className='flex h-[318px] w-[min(264px,100vw)] flex-col p-1.5'>
        <button type='button' role='menuitem' autoFocus className={item} onClick={() => setStep('open')}>
          <PaletteIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Open quick save</span>{kmap.shortcut && <Kbd>{said(kmap.shortcut)}</Kbd>}
        </button>
        <button type='button' role='menuitem' className={item} onClick={() => { api.openGallery(); reset(); }}>
          <GridIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Open gallery</span>
        </button>
        <Separator className='-mx-1.5 my-1 data-horizontal:w-auto' />
        {/* A whole row toggles. The switch only shows the state, so one click can't flip it twice. */}
        <button type='button' role='menuitemcheckbox' aria-checked={onTop} className={item} onClick={() => { setOnTop(!onTop); api.setOnTop(!onTop); }}>
          <PinTopIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Keep on top</span>
          <SwitchLook checked={onTop} />
        </button>
        <button type='button' role='menuitemcheckbox' aria-checked={locked} className={item} onClick={() => { const v = !locked; setLocked(v); api.setSetting('widgetLocked', v).catch(() => {}); }}>
          <PadlockIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Lock in place</span>
          <SwitchLook checked={locked} />
        </button>
        <button type='button' role='menuitem' className={item} onClick={() => { reset(); api.resetWidgetPosition(); }}>
          <ResetPositionIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Reset position</span>
        </button>
        <button type='button' role='menuitem' className={item} onClick={() => minimize(restRef.current !== 'mini')}>
          <MinimizeIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>{restRef.current === 'mini' ? 'Bring Bubble back' : 'Shrink Bubble'}</span>
        </button>
        <button type='button' role='menuitem' className={item} onClick={() => { reset(); api.hideWidget(); }}>
          <HideIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Hide Bubble</span>
        </button>
        <Separator className='-mx-1.5 my-1 data-horizontal:w-auto' />
        <button type='button' role='menuitem' className={`${item} text-destructive hover:bg-destructive/15 focus-visible:bg-destructive/15`} onClick={() => api.quit()}>
          <QuitIcon className='size-4' /><span className='flex-1 text-left'>Quit Pandora</span>
        </button>
      </div>
    );
  }

  if (step === 'dropping' && dropRun) {
    return <DropSave bare run={dropRun} onCancel={dropRun.total > 1 ? () => { stopDrop.current = true; } : undefined} />;
  }

  if (step === 'quick') {
    return pill('border-border', 'status', <>
      <span className='pd-heat-spinner flex size-10 flex-none items-center justify-center rounded-full bg-muted'><HeatLogo size={24} busy /></span>
      <span className='min-w-0 flex-1 truncate text-sm font-medium'>{quickNote.endsWith('…') ? <Shimmer className='text-muted-foreground'>{quickNote}</Shimmer> : quickNote}</span>
    </>);
  }

  if (step === 'unlock') {
    return <div data-pd-pill='status' data-tone='border-border' className='flex h-14 w-[min(252px,100vw)]'>
      <button type='button' onClick={() => void api.boards.unlock()} onDragOver={(e) => e.preventDefault()} onDrop={dropOnStar} title={`Ctrl Alt U does the same`} className='flex min-w-0 flex-1 items-center gap-2.5 rounded-full pl-2 pr-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50'>
        <span className='flex size-10 flex-none items-center justify-center rounded-full bg-secondary'><PadlockIcon className='size-4.5' /></span><span className='truncate text-sm font-medium'>Click to unlock the board</span>
      </button></div>;
  }

  if (step === 'empty') {
    return pill('border-border', 'status', <>
      <span className='flex size-10 flex-none items-center justify-center rounded-full bg-secondary'><UploadIcon className='size-4.5' /></span>
      <span className='flex min-w-0 flex-1 flex-col'>
        <span className='text-sm font-semibold'>{noCopy ? 'Nothing selected' : 'The box is waiting'}</span>
        <span className='truncate text-xs text-muted-foreground'>{noCopy ? 'Select something first' : 'Copy a link or snip with Win Shift S'}</span>
      </span>
      <Button variant='ghost' size='icon-lg' className='rounded-full text-muted-foreground' aria-label='Close' onClick={reset}><CloseIcon /></Button>
    </>);
  }

  const thumb = (src: string | null, kind: 'image' | 'link' | 'note' | 'video' | 'sound', badge: React.ReactNode) => (
    <span data-kyma-still='' className='relative size-10 flex-none rounded-full'>
      <span className='flex size-10 items-center justify-center overflow-hidden rounded-full bg-muted ring-1 ring-foreground/10'>
        {src ? <img src={src} alt='' className='pd-pop-in size-full object-cover' /> : kind === 'note' ? <NoteIcon className='size-4 text-muted-foreground' /> : kind === 'link' ? <LinkIcon className='size-4 text-muted-foreground' /> : kind === 'sound' ? <SoundIcon className='size-4 text-muted-foreground' /> : kind === 'video' ? <VideoIcon className='size-4 text-muted-foreground' /> : <ImageIcon className='size-4 text-muted-foreground' />}
      </span>
      {badge}
    </span>
  );

  if (step === 'dupe' && pending?.duplicate) {
    const d = pending.duplicate;
    return pill('border-border', 'status', <>
      <motion.span className='flex' animate={{ x: [0, -5, 5, -3, 2, 0], rotate: [0, -4, 4, -2, 1, 0] }} transition={{ duration: 0.5, delay: 0.35 }}>
      {thumb(pending.preview, pending.media || pending.kind, <span className='pd-badge absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-card'><CopyIcon className='size-2.5' /></span>)}
      </motion.span>
      <span className='flex min-w-0 flex-1 flex-col'>
        <span className='text-sm font-semibold'>Already saved</span>
        <span className='truncate text-xs text-muted-foreground'>{shortDate(d.createdAt)}{d.collections.length ? ` · ${labelOf(d.collections[0])}` : ''}</span>
      </span>
      <Button size='lg' className='rounded-full' onClick={() => { setQuickNote('Saving…'); setStep('quick'); commit(pending, coll); }}>Save again</Button>
      <Button variant='secondary' size='icon-lg' className='rounded-full' aria-label='View the saved one' onClick={() => { api.openGallery(d.id); reset(); }}><ArrowUpRightIcon /></Button>
    </>);
  }

  if (step === 'saved' && saved) {
    return pill('border-success/35', 'status', <>
      {thumb(saved.thumb, saved.kind, (
        <span className='pd-badge pd-heat absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full ring-2 ring-card'>
          <HeatTick size={10} on />
        </span>
      ))}
      <span className='flex min-w-0 flex-1 flex-col'>
        <span className='truncate text-sm font-semibold'>{saved.count && saved.count > 1 ? `${saved.count} saved to ${labelOf(saved.to)}` : `Saved to ${labelOf(saved.to)}`}</span>
        <span className='truncate text-xs text-muted-foreground'>{saved.note}</span>
      </span>
      <Button variant='ghost' size='lg' className='rounded-full px-3' onClick={() => { window.clearTimeout(timer.current); setStep('move'); }}>Change</Button>
      <Button variant='ghost' size='icon-lg' className={`rounded-full ${saved.tags?.length ? 'text-highlight' : 'text-muted-foreground hover:text-foreground'}`} aria-label={saved.tags?.length ? `Labels: ${saved.tags.join(', ')}` : 'Add labels'} title={saved.tags?.length ? `Labels: ${saved.tags.join(', ')}` : 'Add labels'} onClick={() => { window.clearTimeout(timer.current); setStep('tag'); }}><TagIcon /></Button>
      <Button variant='ghost' size='icon-lg' className='rounded-full text-muted-foreground hover:text-foreground' aria-label={saved.ids.length > 1 ? 'Undo, take these out' : 'Undo, take it out'} title='Undo' onClick={undoSave}><UndoIcon /></Button>
      <Button variant='secondary' size='icon-lg' className='rounded-full' aria-label='View in Pandora' onClick={() => { api.openGallery(saved.id); reset(); }}><ArrowUpRightIcon /></Button>
      {bar.ms > 0 && (
        <motion.span key={bar.at} aria-hidden data-dw-skip='' className='pd-heat absolute bottom-0 left-7 right-7 h-0.5 origin-left rounded-full'
          // Reduced motion: a still line, like the gallery's toast timer.
          initial={calm() ? false : { scaleX: 1, opacity: 0.9 }} animate={calm() ? { scaleX: 1, opacity: 0.5 } : { scaleX: 0, opacity: 0.5 }} transition={calm() ? { duration: 0 } : { duration: bar.ms / 1000, ease: 'linear' }} />
      )}
    </>);
  }

  if (step === 'undone' && saved) {
    return pill('border-border', 'status', <>
      <span className='flex size-10 flex-none items-center justify-center rounded-full bg-secondary'><DeleteIcon className='size-4.5' /></span>
      <span className='flex min-w-0 flex-1 flex-col'>
        <span className='truncate text-sm font-semibold'>{saved.ids.length > 1 ? `Took ${saved.ids.length} out of the box` : 'Took it out of the box'}</span>
        <span className='truncate text-xs text-muted-foreground'>Still in Trash if you need it</span>
      </span>
      <Button size='lg' className='rounded-full' onClick={putBack}>Put back</Button>
      {bar.ms > 0 && (
        <motion.span key={bar.at} aria-hidden className='absolute bottom-0 left-7 right-7 h-0.5 origin-left rounded-full bg-muted-foreground/50'
          initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: bar.ms / 1000, ease: 'linear' }} />
      )}
    </>);
  }

  if (step === 'move' && saved) {
    const cur = saved.to === UNSORTED ? '' : saved.to;
    return (
      <div className='flex h-[300px] w-[min(360px,100vw)] flex-col'>
        <div className='flex flex-none items-center gap-2.5 border-b border-divider p-2'>
          {thumb(saved.thumb, saved.kind, null)}
          <span className='min-w-0 flex-1 font-heading text-sm font-semibold'>Move to…</span>
          <Button variant='ghost' size='icon-lg' className='rounded-full text-muted-foreground' aria-label='Done' onClick={() => setStep('saved')}><CloseIcon /></Button>
        </div>
        <div role='listbox' aria-label='Move to collection' onKeyDown={arrowList} className='pd-thin min-h-0 flex-1 overflow-y-auto p-1.5'>
          {widgetColls.map((c) => <Row key={c} name={c} on={cur === c} onPick={() => moveTo(c)} round='rounded-2xl' />)}
          <Row name={UNSORTED} on={cur === ''} hint='no collection' onPick={() => moveTo('')} round='rounded-2xl' />
        </div>
      </div>
    );
  }

  if (step === 'mask' && asking) {
    return <div style={{ width: ASK_W }}><MaskAsk key={asking.it.id} it={asking.it} ask={asking.ask} plain={asking.it.kind !== 'note'} onGone={() => { if (stepRef.current !== 'mask') return; setStep('saved'); armSaved(2200); }} /></div>;
  }

  if (step === 'tag' && saved) {
    const done = () => { setStep('saved'); armSaved(2200); };
    return (
      <div className='flex h-[300px] w-[min(360px,100vw)] flex-col'>
        <div className='flex flex-none items-center gap-2.5 border-b border-divider p-2'>
          {thumb(saved.thumb, saved.kind, null)}
          <span className='min-w-0 flex-1 truncate font-heading text-sm font-semibold'>{saved.ids.length > 1 ? `Label these ${saved.ids.length}` : 'Label it'}</span>
          <Button variant='ghost' size='icon-lg' className='rounded-full text-muted-foreground' aria-label='Done' onClick={done}><CloseIcon /></Button>
        </div>
        <TagPicker known={lib.tags || []} value={saved.tags || []} onChange={tagSaved} onDone={done} className='min-h-0 flex-1 p-3' />
      </div>
    );
  }

  if (step === 'savefail') {
    // Calm layout, red Kyma wave across it (the same wave as "Already saved").
    return pill('', 'alert', <>
      <span data-kyma-still='' className='relative flex size-10 flex-none items-center justify-center rounded-full bg-[color-mix(in_oklab,var(--card),var(--destructive)_12%)] text-destructive'><HeatCross size={18} /></span>
      <span className='relative flex min-w-0 flex-1 flex-col'>
        <span className='text-sm font-semibold'>Couldn't save</span>
        <span className='truncate text-xs text-muted-foreground' title={saveError}>{saveError || 'Something went wrong'}</span>
      </span>
      <Button variant='secondary' size='lg' className='relative rounded-full' onClick={() => { const p = pendingRef.current; if (p) commit(p, coll); else { setStep('idle'); pasteFromStar(); } }}>Retry</Button>
      <Button variant='ghost' size='icon-lg' className='relative rounded-full text-muted-foreground' aria-label='Dismiss' onClick={reset}><CloseIcon /></Button>
    </>);
  }

  // ---------- the card ----------
  const isShot = pending?.kind === 'image';
  const isSuggested = !!suggestion && coll === suggestion && (step === 'preview' || step === 'failed');
  const pillDisabled = step === 'open' || step === 'drag';
  const others = [...widgetColls.filter((c) => c !== suggestion), ...(coll && !widgetColls.includes(coll) && coll !== suggestion ? [coll] : [])];
  const dup = step === 'preview' ? pending?.duplicate : null;
  const withLink = step === 'open' || step === 'drag' || (step === 'preview' && isShot);
  const closeBtn = (label: string, onTop = false) => (
    <Button variant='secondary' size='icon-sm' aria-label={label} onClick={reset}
      className={`absolute right-2 top-2 rounded-full ${onTop ? 'z-[1] bg-background/92' : ''}`}><CloseIcon /></Button>
  );

  return (
    <div className='flex h-[326px] w-[min(360px,100vw)] flex-col gap-2.5 p-2.5'>
      <div
        className={`relative flex h-[200px] flex-none items-center justify-center overflow-hidden rounded-xl transition-colors duration-300 ${step === 'preview' && !isShot ? 'bg-primary/15' : step === 'failed' ? 'bg-muted/60' : 'pd-dots bg-muted/60'}`}
        onDragOver={(e) => { e.preventDefault(); if (stepRef.current === 'open') setStep('drag'); }}
        onDragLeave={() => { if (stepRef.current === 'drag') setStep('open'); }}
        onDrop={onDrop}
      >
        <AnimatePresence initial={false} mode='popLayout'>
        <motion.div key={step} variants={inner} initial='initial' animate='animate' exit='exit' className='absolute inset-0 flex items-center justify-center'>
        {step === 'open' && (
          <>
            <button type='button' onClick={fromClipboard} className='pd-fade-in absolute inset-0 flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-input bg-muted/40 outline-none focus-visible:border-ring'>
              <span className='flex size-10 items-center justify-center rounded-full bg-secondary'><UploadIcon className='size-4.5' /></span>
              <span className='font-heading text-sm font-semibold'>{clipEmpty ? 'The box is waiting' : 'Paste or drop it in the box'}</span>
              {clipEmpty ? (
                <span className='px-8 text-center text-xs leading-4.5 text-muted-foreground'>Snip with <b className='font-medium text-foreground'>{os('Win Shift S')}</b> or copy a file or link, then click here, or just drop one.</span>
              ) : (
                <span className='flex items-center gap-1.5 text-xs text-muted-foreground'><Kbd>Ctrl V</Kbd>or drop a file</span>
              )}
            </button>
            {closeBtn('Close')}
          </>
        )}

        {step === 'drag' && (
          <div className='pd-fade-in pd-heat-field pd-heat-dash absolute inset-0 flex flex-col items-center justify-center gap-2.5 rounded-xl'>
            <span className='pd-heat pd-ring flex size-11 items-center justify-center rounded-full'><DropIcon className='size-5' /></span>
            <span className='font-heading text-sm font-semibold'>Drop it in the box</span>
            <span className='text-xs text-highlight'>Pictures, videos and sounds · drop several on Bubble to save them all</span>
          </div>
        )}

        {step === 'fetching' && (
          <>
            <div aria-hidden className='pd-fade-in flex h-[70%] w-[76%] flex-col gap-2 rounded-xl bg-card p-3'>
              <Skeleton className='h-[9px] w-[38%] rounded-sm' />
              <div className='flex flex-1 gap-1.5'><Skeleton className='flex-1 rounded-md' /><Skeleton className='flex-1 rounded-md' /><Skeleton className='flex-1 rounded-md' /></div>
              <Skeleton className='h-11 rounded-md' />
            </div>
            <Badge data-pd-pill='status' variant='secondary' className='absolute bottom-2 left-2 h-[26px] max-w-[calc(100%-16px)] gap-2 bg-background/92 pl-[13px] pr-[17px]'>
              <Spinner className='size-3 text-highlight' />
              <Shimmer className='truncate'>{`Getting the full-size image from ${fetchHost}…`}</Shimmer>
            </Badge>
            {closeBtn('Cancel', true)}
          </>
        )}

        {step === 'preview' && pending?.kind === 'note' && (
          <>
            <div key={pending.token} className='pd-pop-in absolute inset-0 flex flex-col gap-2 overflow-hidden p-4 pr-11 text-left'>
              <span className='flex items-center gap-1.5 text-xs font-medium text-muted-foreground'><NoteIcon className='size-3.5' />Note</span>
              <p className='m-0 line-clamp-5 whitespace-pre-wrap text-sm leading-5 [overflow-wrap:anywhere]'>{pending.sensitive?.length ? maskText(plainWords(pending.text || ''), { sure: true }) : plainWords(pending.text || '')}</p>
            </div>
            {!!pending.sensitive?.length && (
              <div className='pd-drop absolute inset-x-2 bottom-2 flex items-center gap-2 rounded-xl bg-background/92 px-2.5 py-2 text-xs font-medium leading-4'>
                <span className='flex size-5 flex-none items-center justify-center rounded-full bg-primary text-primary-foreground'><PadlockIcon className='size-3' /></span>
                <span className='min-w-0 flex-1'>Looks like {describe(pending.sensitive)}. It’ll be saved masked.</span>
              </div>
            )}
            {dup && !pending.sensitive?.length && (
              <div className='pd-drop absolute inset-x-2 bottom-2 flex items-center gap-2 rounded-xl bg-background/92 px-2.5 py-2 text-xs font-medium leading-4'>
                <span className='flex size-5 flex-none items-center justify-center rounded-full bg-primary text-primary-foreground'><CopyIcon className='size-3' /></span>
                <span className='min-w-0 flex-1'>Already saved on {shortDate(dup.createdAt)}</span>
              </div>
            )}
            {closeBtn('Discard', true)}
          </>
        )}

        {step === 'preview' && pending?.media && !pending.preview && (
          <>
            <div key={pending.token} className='pd-pop-in absolute inset-0 flex items-center justify-center p-6 pb-10'>{pending.media === 'sound' ? <SoundFace it={{ ...pending, id: pending.token, video: pending.title } as unknown as Item} size='mini' /> : <VideoIcon className='size-10 text-muted-foreground' />}</div>
            <Badge variant='secondary' className='absolute bottom-2 left-2 h-[26px] max-w-[calc(100%-16px)] gap-1.5 bg-background/92 pl-2.5 pr-[17px]'>
              {pending.media === 'sound' ? <SoundIcon className='size-3.5' /> : <VideoIcon className='size-3.5' />}<span className='truncate'>{[pending.title, pending.length ? clock(pending.length) : ''].filter(Boolean).join(' · ')}</span>
            </Badge>
            {closeBtn('Discard', true)}
          </>
        )}

        {step === 'preview' && pending?.preview && (
          <>
            <img key={pending.token} src={pending.preview} alt='' className='pd-pop-in absolute inset-0 size-full object-contain' />
            <Badge variant='secondary' title={pending.url || undefined} className='absolute bottom-2 left-2 h-[26px] max-w-[calc(100%-16px)] gap-1.5 bg-background/92 pl-2.5 pr-[17px]'>
              <span className={`flex size-4 flex-none items-center justify-center rounded-full ${isShot ? 'bg-foreground text-background' : 'bg-primary text-primary-foreground'}`}>
                {pending.media ? <VideoIcon className='size-2.5' /> : isShot ? <SnipIcon className='size-2.5' /> : <LinkIcon className='size-2.5' />}
              </span>
              <span className='truncate'>{pending.media ? `Video${pending.length ? ` · ${clock(pending.length)}` : ''}` : isShot ? 'Screenshot' : pending.site}{pending.width ? ` · ${pending.width} × ${pending.height}` : ''}</span>
            </Badge>
            {dup && (
              <div className='pd-drop absolute inset-x-2 top-2 flex items-center gap-2 rounded-xl bg-background/92 px-2.5 py-2 pr-10 text-xs font-medium leading-4' style={{ animationDelay: '180ms' }}>
                <span className='flex size-5 flex-none items-center justify-center rounded-full bg-primary text-primary-foreground'><CopyIcon className='size-3' /></span>
                <span className='min-w-0 flex-1'>Already saved on {shortDate(dup.createdAt)}{dup.collections.length ? <>, in <b className='font-semibold'>{labelOf(dup.collections[0])}</b></> : ''}</span>
              </div>
            )}
            {closeBtn('Discard', true)}
          </>
        )}

        {step === 'failed' && (
          <>
            <div className='pd-pop-in flex flex-col items-center gap-2 px-6 text-center'>
              <span className='flex size-10 items-center justify-center rounded-full bg-destructive/15'><ImageIcon className='size-4.5 text-destructive' /></span>
              <span className='font-heading text-sm font-semibold'>{pending ? 'Couldn\'t get an image' : 'Couldn\'t read that'}</span>
              <span className='text-xs leading-4.5 text-muted-foreground'>
                {failText}{pending ? <> Save the link anyway, or snip it with <b className='font-medium text-foreground'>{os('Win Shift S')}</b>.</> : ''}
              </span>
              {linkText && (
                <Button variant='secondary' size='sm' className='mt-0.5 rounded-full' onClick={() => takeLink(linkText)}>
                  <RetryIcon data-icon='inline-start' />Try again
                </Button>
              )}
            </div>
            {closeBtn('Close')}
          </>
        )}
        </motion.div>
        </AnimatePresence>

        <AnimatePresence>
        {tagging && <BubbleTags key='tags' known={lib.tags || []} value={tags} onChange={setTags} onDone={() => { setTagging(false); window.setTimeout(() => saveBtn.current?.focus(), 0); }} />}
        {menu && (
          <motion.div key='picker' style={{ transformOrigin: '30% 100%' }}
            initial={{ opacity: 0, y: 28, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1, transition: soft }} exit={{ opacity: 0, y: 20, scale: 0.98, transition: quick }}
            className='absolute inset-0 z-[3] flex flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-lg border border-foreground/10'>
            <div role='listbox' aria-label='Save to collection' onKeyDown={arrowList} className='pd-thin min-h-0 flex-1 overflow-y-auto p-1'>
              {suggestion && (
                <>
                  <div aria-hidden className='flex items-center gap-1.5 px-2.5 py-1 text-xs text-muted-foreground'><Mark size={12} color='var(--highlight)' />Suggested</div>
                  <Row name={suggestion} on={coll === suggestion} onPick={() => { setColl(suggestion); setMenu(false); }} round='rounded-lg' />
                </>
              )}
              <div aria-hidden className='px-2.5 py-1 text-xs text-muted-foreground'>Your collections</div>
              {others.map((c) => <Row key={c} name={c} on={coll === c} onPick={() => { setColl(c); setMenu(false); }} round='rounded-lg' />)}
              <Row name={UNSORTED} on={coll === ''} hint='no collection' onPick={() => { setColl(''); setMenu(false); }} round='rounded-lg' />
            </div>
            <div className='flex-none border-t border-divider p-1'>
              {naming ? (
                <div className='flex items-center gap-1.5'>
                  <label htmlFor='pw-new' className='sr-only'>New collection name</label>
                  <Input
                    id='pw-new' autoFocus value={newName} maxLength={40} placeholder='Name it, e.g. Empty states'
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); createColl(); } }}
                    className='h-9 min-w-0 flex-1 rounded-lg'
                  />
                  <Button size='lg' className='rounded-lg' onClick={createColl} disabled={!newName.trim()}>Create</Button>
                </div>
              ) : (
                <Button variant='ghost' size='lg' className='w-full justify-start gap-2.5 rounded-lg px-2.5' onClick={() => { setNaming(true); setNewName(''); }}>
                  <AddIcon data-icon='inline-start' />New collection…
                </Button>
              )}
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </div>

      <div className='flex flex-none gap-2'>
        {withLink && (
          <InputGroup className='h-10 min-w-0 flex-1 rounded-full'>
            <InputGroupAddon><LinkIcon className='size-3.5' /></InputGroupAddon>
            <label htmlFor='w-link' className='sr-only'>Where it's from (optional)</label>
            <InputGroupInput id='w-link' value={sourceLink} onChange={(e) => setSourceLink(e.target.value)} placeholder='Add a link' />
          </InputGroup>
        )}
        <Button
          variant='outline' disabled={pillDisabled} onClick={() => { setMenu(!menu); setTagging(false); setNaming(false); }}
          aria-haspopup='listbox' aria-expanded={menu}
          title={isSuggested ? 'Suggested by Pandora — click to change' : pillDisabled ? 'Last used collection' : 'Collection'}
          className={`h-10 justify-start rounded-full pl-3.5 pr-3 ${withLink ? 'w-[132px] flex-none' : 'min-w-0 flex-1'} ${isSuggested ? 'border-highlight/40' : ''}`}
        >
          {isSuggested ? <Mark size={12} color='var(--highlight)' /> : <FolderIcon className='size-3.5 text-muted-foreground' />}
          <span className='min-w-0 flex-1 truncate text-left'>{labelOf(coll || UNSORTED)}</span>
          <ChevronDownIcon className={`size-3.5 text-muted-foreground transition-transform ${menu ? 'rotate-180' : ''}`} />
        </Button>
        <Button variant='outline' disabled={pillDisabled} aria-expanded={tagging} aria-label={tags.length ? `Labels: ${tags.join(', ')}` : 'Add labels'} title={tags.length ? `Labels: ${tags.join(', ')}` : 'Add labels'}
          onClick={() => { setTagging(!tagging); setMenu(false); setNaming(false); }} className={`h-10 flex-none rounded-full ${tags.length ? 'gap-1.5 px-2.5' : 'w-10 px-0'}`}>
          <TagIcon className={`size-4 ${tags.length ? 'text-highlight' : 'text-muted-foreground'}`} />{tags.length > 0 && <ButtonCount n={tags.length} />}
        </Button>
      </div>

      {dup ? (
        <div className='flex flex-none gap-2'>
          <Button variant='outline' className='h-11 flex-1 rounded-full' onClick={() => { api.openGallery(dup.id); reset(); }}>
            View existing<ArrowUpRightIcon data-icon='inline-end' />
          </Button>
          <Button ref={saveBtn} className='h-11 flex-1 rounded-full' onClick={save}>Save again</Button>
        </div>
      ) : (
        <Button ref={saveBtn} onClick={save} disabled={!ready} className='pd-press h-11 flex-none gap-2 rounded-full font-semibold'>
          {step === 'fetching' ? 'Fetching…' : step === 'failed' && pending ? 'Save link only' : 'Save'}
          <Kbd className='bg-primary-foreground/15 text-primary-foreground'>Enter</Kbd>
        </Button>
      )}
    </div>
  );
  })();

  const [w, h] = sizeOf(step);
  // Growing out of the P uses the morph's overshoot; going back to the P is the plain close.
  const area = React.useRef(w * h); const grows = w * h >= area.current;
  React.useEffect(() => { area.current = w * h; });
  // The edge is drawn on top (::after) so the views inside can never paint over it; an inset ring sat underneath them and broke.
  const tone = step === 'saved' ? 'after:border-[color-mix(in_oklch,var(--heat-2)_60%,transparent)]' : step === 'savefail' ? 'after:border-destructive/45'
    : step === 'idle' || step === 'mini' ? 'after:border-border hover:after:border-ring' : 'after:border-border';
  // Solid: a transparent window has nothing behind it to blur, so a see-through menu just shows the taskbar.
  const glass = step === 'menu' || step === 'move' || step === 'tag' ? 'bg-popover text-popover-foreground' : 'bg-card text-card-foreground';
  return (
    <MotionConfig reducedMotion='user'>
      <motion.div
        initial={false}
        animate={{ width: w, height: h, borderRadius: radiusOf(step) }}
        transition={grows ? morphOpen : morphClose}
        onAnimationComplete={settle}
        className={`fixed bottom-0 right-0 overflow-hidden transition-[background-color] duration-300 after:pointer-events-none after:absolute after:inset-0 after:z-10 after:rounded-[inherit] after:border after:transition-colors after:duration-300 ${tone} ${glass}`}
      >
        <AnimatePresence initial={false} mode='popLayout'>
          <motion.div key={shapeOf(step)} variants={morphSwap} initial='initial' animate='animate' exit='exit'
            className='absolute bottom-0 right-0 origin-bottom-right'>
            {view}
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </MotionConfig>
  );
}

// round: the row's corners, set by its container (concentric with the shape around it)
// Up/Down/Home/End move between the options of a list (the collection pickers).
function arrowList(e: React.KeyboardEvent<HTMLElement>) {
  const opts = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="option"]')];
  const i = opts.indexOf(document.activeElement as HTMLElement);
  const to = e.key === 'ArrowDown' ? Math.min(opts.length - 1, i + 1) : e.key === 'ArrowUp' ? Math.max(0, i < 0 ? 0 : i - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? opts.length - 1 : -2;
  if (to === -2 || !opts.length) return;
  e.preventDefault(); opts[to]?.focus(); opts[to]?.scrollIntoView({ block: 'nearest' });
}

function Row({ name, on, hint, onPick, round = 'rounded-xl' }: { name: string; on: boolean; hint?: string; onPick: () => void; round?: string }) {
  return (
    <button type='button' role='option' aria-selected={on} onClick={onPick}
      className={`flex h-9 w-full items-center gap-2.5 ${round} px-2.5 text-sm outline-none hover:bg-foreground/10 focus-visible:bg-foreground/10 ${on ? 'bg-foreground/10 font-medium' : ''}`}>
      <CollTile name={name} />
      <span className='min-w-0 flex-1 truncate text-left'>{labelOf(name)}{homeOf(name) && <span className='font-normal text-muted-foreground'> in {homeOf(name)}</span>}</span>
      {hint && <span className='flex-none text-xs text-muted-foreground'>{hint}</span>}
      {on && <CheckIcon className='size-4 flex-none' />}
    </button>
  );
}

warmUp();
installGlide();
createRoot(document.getElementById('root')!).render(<Widget />);
