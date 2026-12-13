// Updates: the panel in Settings › About, the banner over the gallery and
// the patch notes both show. The state comes from main (lib/updater.js),
// so all of them always say the same thing.
import * as React from 'react';
import { motion } from 'motion/react';
import { api, relTime, type Release, type UpdateState } from './api';
import { HeatLogo } from './HeatLogo';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { CheckIcon, DownloadIcon, ExternalIcon, RestartIcon, RetryIcon } from './icons';
import { soft, quick } from './motion';
import { Shimmer } from './kit';
import { ThinkingOrb } from 'thinking-orbs';

// ---------------- patch notes ----------------
// A small Markdown reader for GitHub release notes: headings, lists, bold,
// italics, code and links. It builds React elements, never raw HTML.
type Block = { kind: 'h' | 'p' | 'li'; depth: number; text: string; ordered?: boolean };

function blocks(md: string): Block[] {
  const out: Block[] = [];
  const clean = md.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '').replace(/\r/g, '');
  let para: string[] = [];
  const flush = () => { if (para.length) { out.push({ kind: 'p', depth: 0, text: para.join(' ') }); para = []; } };
  for (const raw of clean.split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim() || /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { flush(); continue; }
    const h = /^\s{0,3}#{1,6}\s+(.*)$/.exec(line);
    const li = /^(\s*)(?:[-*+]|(\d+)[.)])\s+(.*)$/.exec(line);
    if (h) { flush(); out.push({ kind: 'h', depth: 0, text: h[1].replace(/#+$/, '').trim() }); }
    else if (li) { flush(); out.push({ kind: 'li', depth: li[1].replace(/\t/g, '  ').length >= 2 ? 1 : 0, text: li[3], ordered: !!li[2] }); }
    else if (out.length && out[out.length - 1].kind === 'li' && /^\s{2,}\S/.test(line) && !para.length) out[out.length - 1].text += ' ' + line.trim();
    else para.push(line.trim());
  }
  flush();
  return out;
}

function inline(text: string, key = 0): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const re = /(\*\*|__)(.+?)\1|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|(?<![\w*])[*_]([^*_]+)[*_](?![\w*])/g;
  let last = 0; let m: RegExpExecArray | null; let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const k = `${key}-${i++}`;
    if (m[2]) parts.push(<strong key={k} className='font-semibold text-foreground'>{inline(m[2], i)}</strong>);
    else if (m[3]) parts.push(<code key={k} className='rounded bg-muted px-1 py-0.5 font-mono text-[12px]'>{m[3]}</code>);
    else if (m[4]) {
      const href = m[5];
      parts.push(/^https?:\/\//.test(href)
        ? <a key={k} href={href} onClick={(e) => { e.preventDefault(); api.openExternal(href); }} className='text-foreground underline decoration-foreground/30 underline-offset-2 hover:decoration-foreground'>{m[4]}</a>
        : <React.Fragment key={k}>{m[4]}</React.Fragment>);
    } else if (m[6]) parts.push(<em key={k}>{m[6]}</em>);
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function PatchNotes({ md }: { md: string }) {
  const bs = blocks(md);
  if (!bs.length) return <p className='m-0 text-sm leading-5 text-muted-foreground'>No notes came with this one.</p>;
  return (
    <div className='flex flex-col gap-2 text-sm leading-[22px] text-muted-foreground'>
      {bs.map((b, i) => b.kind === 'h'
        ? <h4 key={i} className='m-0 mt-1.5 font-heading text-[13px] font-semibold uppercase tracking-wider text-foreground first:mt-0'>{inline(b.text)}</h4>
        : b.kind === 'li'
          ? <div key={i} className={`flex gap-2.5 ${b.depth ? 'pl-5' : ''}`}><span aria-hidden className='mt-[9px] size-1.5 flex-none rounded-full bg-[var(--heat-2)]' /><span className='min-w-0'>{inline(b.text, i)}</span></div>
          : <p key={i} className='m-0'>{inline(b.text, i)}</p>)}
    </div>
  );
}

const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

// A release's own title, when it says more than "Pandora 1.4.0".
const subtitle = (r: Release) => r.name.replace(/^(pandora\s*)?v?\d+\.\d+\.\d+\s*[-–:·]?\s*/i, '').trim();

function ReleaseNotes({ releases }: { releases: Release[] }) {
  return (
    <div tabIndex={0} role='region' aria-label='Patch notes' className='pd-thin flex max-h-[220px] flex-col gap-5 overflow-y-auto rounded-md pr-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50'>
      {releases.map((r) => (
        <section key={r.version} className='flex flex-col gap-2'>
          {releases.length > 1 && (
            <div className='flex items-baseline gap-2'>
              <span className='font-heading text-sm font-semibold text-foreground'>{r.version}</span>
              {subtitle(r) && <span className='min-w-0 truncate text-sm text-muted-foreground'>{subtitle(r)}</span>}
              <span className='ml-auto flex-none text-xs text-muted-foreground'>{day(r.date)}</span>
            </div>
          )}
          <PatchNotes md={r.notes} />
        </section>
      ))}
    </div>
  );
}

// ---------------- Settings › About › Updates ----------------
export function UpdatePanel({ auto, onAuto }: { auto: boolean; onAuto: (v: boolean) => void }) {
  const [u, setU] = React.useState<UpdateState | null>(null);
  React.useEffect(() => {
    let live = true;
    api.getUpdate().then((s) => live && setU(s)).catch(() => {});
    const off = api.onUpdate((s) => live && setU(s));
    return () => { live = false; off?.(); };
  }, []);
  if (!u) return null;

  const check = () => api.checkForUpdates().catch(() => {});
  const looked = u.lastChecked ? ` Looked ${relTime(u.lastChecked)}.` : '';
  const rowCls = 'flex min-h-16 items-center gap-4 px-4 py-3';
  const text = (t: React.ReactNode, d: React.ReactNode) => (
    <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
      <span className='text-sm font-medium leading-5'>{t}</span>
      <span className='text-sm leading-5 text-muted-foreground'>{d}</span>
    </div>
  );
  const big = u.phase === 'available' || u.phase === 'downloading' || u.phase === 'ready' || (u.phase === 'error' && u.during === 'download');
  const notes = u.releases || [];

  let head: React.ReactNode;
  if (u.phase === 'checking') head = <div className={rowCls}>{text(<Shimmer className='text-muted-foreground'>Looking for a newer box…</Shimmer>, `You have Pandora ${u.current}.`)}<ThinkingOrb state='searching' theme='dark' size={20} className='flex-none' /></div>;
  else if (u.phase === 'none') head = <div className={rowCls}>{text(<span className='flex items-center gap-1.5'><CheckIcon className='size-4' />You have the newest box</span>, `Pandora ${u.current} is the latest.${looked}`)}<Button variant='outline' className='rounded-full' onClick={check}>Check again</Button></div>;
  else if (u.phase === 'error' && u.during !== 'download') head = <div className={rowCls}>{text('Couldn’t look for updates', <span className='text-destructive'>{u.error}</span>)}<Button variant='outline' className='rounded-full' onClick={check}><RetryIcon data-icon='inline-start' />Try again</Button></div>;
  else if (!big) head = <div className={rowCls}>{text('Is there a newer box?', `You have Pandora ${u.current}.${looked}`)}<Button variant='secondary' className='rounded-full' onClick={check}>Check for updates</Button></div>;
  else head = (
    <div className='flex flex-col gap-4 p-4'>
      <div className='flex items-center gap-3.5'>
        <HeatLogo size={40} />
        <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
          <span className='font-heading text-base font-semibold leading-6'>
            {u.phase === 'ready' ? `Pandora ${u.version} is ready` : `Pandora ${u.version} is here`}
          </span>
          <span className='text-pretty text-sm text-muted-foreground'>
            {u.phase === 'ready' ? 'Downloaded. Restart and the new box opens.'
              : notes.length > 1 ? `${notes.length} updates since ${u.current}, newest first.`
              : `Released ${day(u.date)}. You have ${u.current}.`}
          </span>
        </div>
        {u.phase === 'ready'
          ? <Button className='flex-none rounded-full' onClick={() => api.restartToUpdate()}><RestartIcon data-icon='inline-start' />Restart to update</Button>
          : u.phase === 'downloading'
            ? <Button className='flex-none rounded-full' disabled><Spinner data-icon='inline-start' />Updating…</Button>
            : u.installable
              ? <Button className='flex-none rounded-full' onClick={() => api.downloadUpdate()}><DownloadIcon data-icon='inline-start' />{u.phase === 'error' ? 'Try again' : 'Update now'}</Button>
              : <Button className='flex-none rounded-full' onClick={() => api.openExternal(u.url || u.page)}><ExternalIcon data-icon='inline-start' />Get it on GitHub</Button>}
      </div>
      {u.phase === 'downloading' && (
        <div className='flex flex-col gap-1.5' role='progressbar' aria-valuenow={u.percent || 0} aria-valuemin={0} aria-valuemax={100} aria-label='Downloading the update'>
          <div className='h-1.5 overflow-hidden rounded-full bg-muted'>
            <div className='pd-heat h-full rounded-full transition-[width] duration-300 ease-out' style={{ width: `${Math.max(3, u.percent || 0)}%` }} />
          </div>
          <span className='text-xs tabular-nums text-muted-foreground'>Bringing the new box… {u.percent || 0}%</span>
        </div>
      )}
      {notes.length > 0 && (
        <div className='flex flex-col gap-2 rounded-xl bg-muted/50 p-4 ring-1 ring-foreground/5'>
          <span className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>What’s in the box</span>
          <ReleaseNotes releases={notes} />
        </div>
      )}
      {u.phase === 'error' && <span className='text-sm text-destructive'>{u.error}</span>}
      <span className='text-xs leading-4 text-muted-foreground'>
        {u.phase === 'ready' ? 'Pandora closes for a moment and opens again.'
          : u.installable ? 'Only the app changes. Your saves stay in the box.'
          : u.canInstall ? 'This release has no installer yet. Get it from GitHub.'
          : 'This copy of Pandora can’t update itself. Get the installer from GitHub.'}
      </span>
    </div>
  );

  return (
    <section className='flex flex-col gap-2'>
      <h3 className='m-0 px-1 font-heading text-xs font-semibold uppercase leading-4 tracking-wider text-muted-foreground'>Updates</h3>
      <div className={`flex flex-col divide-y divide-border/60 rounded-2xl bg-card ${big ? 'pd-heat-ring' : 'ring-1 ring-foreground/10'}`}>
        {head}
        <div className={rowCls}>
          <label htmlFor='st-auto-update' className='flex min-w-0 flex-1 flex-col gap-0.5'>
            <span className='text-sm font-medium leading-5'>Look for updates on its own</span>
            <span className='text-pretty text-sm leading-5 text-muted-foreground'>A quiet look at start and twice a day. Only news is shown.</span>
          </label>
          <Switch id='st-auto-update' checked={auto} onCheckedChange={onAuto} />
        </div>
        <div className='flex h-11 items-center gap-3 px-4 text-sm'>
          <span className='flex-1 text-muted-foreground'>Every version and its notes</span>
          <button type='button' onClick={() => api.openExternal(u.page)} className='flex items-center gap-1.5 rounded-md text-sm text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring'>Releases on GitHub<ExternalIcon className='size-3.5' /></button>
        </div>
      </div>
    </section>
  );
}

// ---------------- banner over the gallery ----------------
export function UpdateBanner({ u, onSee, onRestart, onLater }: { u: UpdateState; onSee: () => void; onRestart: () => void; onLater: () => void }) {
  const ready = u.phase === 'ready';
  return (
    <motion.div role='status' initial={{ opacity: 0, y: -12, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto', transition: soft }} exit={{ opacity: 0, y: -8, height: 0, transition: quick }} className='overflow-hidden'>
      <div className='pd-heat-ring flex items-center gap-3 rounded-2xl bg-card py-2 pl-3 pr-2'>
        <span className='pd-heat flex size-8 flex-none items-center justify-center rounded-full'>{ready ? <RestartIcon className='size-4' /> : <DownloadIcon className='size-4' />}</span>
        <span className='flex min-w-0 flex-1 flex-col'>
          <span className='text-sm font-semibold'>{ready ? `Pandora ${u.version} is ready` : `Pandora ${u.version} is here`}</span>
          <span className='text-pretty text-xs text-muted-foreground'>{ready ? 'Restart to finish updating. Your saves aren’t touched.' : 'A newer box is out. See what’s in it before you update.'}</span>
        </span>
        <Button variant='ghost' className='rounded-full' onClick={onLater}>Later</Button>
        {ready
          ? <Button className='rounded-full' onClick={onRestart}>Restart to update</Button>
          : <Button className='rounded-full' onClick={onSee}>See what’s new</Button>}
      </div>
    </motion.div>
  );
}
