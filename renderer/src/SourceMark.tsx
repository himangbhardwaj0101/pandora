// Where a save came from, as the brand's own mark on its brand colour.
import pinterest from './assets/sources/pinterest.svg';
import dribbble from './assets/sources/dribbble.svg';
import behance from './assets/sources/behance.svg';
import x from './assets/sources/x.svg';
import screenshot from './assets/sources/screenshot.svg';
import { SOURCE_META } from './api';
import { GlobeIcon, SoundIcon, VideoIcon } from './icons';

const LOGOS: Record<string, string> = { Pinterest: pinterest, Dribbble: dribbble, Behance: behance, X: x, Screenshot: screenshot };

export function SourceMark({ source, size = 32, className = '' }: { source: string; size?: number; className?: string }) {
  const [letter, bg] = SOURCE_META[source] || SOURCE_META.Web;
  const logo = LOGOS[source];
  const r = Math.round(size * 0.28);
  return (
    <span aria-hidden className={`flex flex-none items-center justify-center text-white ring-1 ring-white/10 ${className}`} style={{ width: size, height: size, borderRadius: r, background: bg }}>
      {logo ? <img src={logo} alt='' draggable={false} style={{ width: size * 0.47, height: size * 0.47 }} />
        : source === 'Video' ? <VideoIcon style={{ width: size * 0.56, height: size * 0.56 }} />
        : source === 'Sound' ? <SoundIcon style={{ width: size * 0.56, height: size * 0.56 }} />
        : source === 'Web' ? <GlobeIcon style={{ width: size * 0.5, height: size * 0.5 }} />
        : <span className='font-heading font-bold' style={{ fontSize: size * 0.4 }}>{letter}</span>}
    </span>
  );
}
