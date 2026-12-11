import { Pause, Play, Shuffle } from 'lucide-react';
import type { Track } from '../../shared/types';
import { useT } from '../i18n';
import { usePlayer } from '../store/player';
import { Cover } from './Cover';

export function CollectionHeader({ cover, coverNode, eyebrow, title, meta, description }: { cover?: string; coverNode?: React.ReactNode; eyebrow: string; title: string; meta?: React.ReactNode; description?: string }) {
  return (
    <div className="flex items-end gap-6 px-6 pb-6 pt-2">
      {coverNode || <Cover src={cover} size={220} className="size-52 shadow-2xl shadow-black/60" />}
      <div className="min-w-0 pb-1">
        <div className="text-xs font-semibold uppercase text-muted">{eyebrow}</div>
        <h1 data-testid="page-title" className="mt-1 line-clamp-2 font-display text-5xl font-extrabold leading-tight tracking-tight" title={title}>
          {title}
        </h1>
        {description && <p className="mt-2 line-clamp-2 max-w-3xl text-sm text-muted">{description}</p>}
        {meta && <div className="mt-2 text-sm text-muted">{meta}</div>}
      </div>
    </div>
  );
}

/** Bouton lecture qui devient pause si la collection est déjà en cours. */
export function PlayButton({ tracks, link, onPlay, label }: { tracks: Track[]; link: string; onPlay: () => void; label?: string }) {
  const t = useT();
  const active = usePlayer((s) => s.context?.link === link && s.index >= 0);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const toggle = usePlayer((s) => s.toggle);
  const playing = active && isPlaying;
  return (
    <button
      data-testid="collection-play"
      aria-label={playing ? t.common.pause : label || t.common.play}
      disabled={!tracks.length}
      onClick={() => (active ? toggle() : onPlay())}
      className="flex size-14 items-center justify-center rounded-full bg-accent text-black shadow-lg transition hover:scale-105 hover:bg-accent-strong disabled:opacity-40"
    >
      {playing ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" className="ml-1" />}
    </button>
  );
}

export function IconAction({ label, onClick, active, children, testId }: { label: string; onClick: (e: React.MouseEvent) => void; active?: boolean; children: React.ReactNode; testId?: string }) {
  return (
    <button
      data-testid={testId}
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-full p-2.5 transition hover:scale-105 ${active ? 'text-accent' : 'text-muted hover:text-fg'}`}
    >
      {children}
    </button>
  );
}

export function ShuffleAction({ onClick }: { onClick: () => void }) {
  const t = useT();
  return (
    <IconAction label={t.common.shuffle} onClick={onClick} testId="collection-shuffle">
      <Shuffle size={24} />
    </IconAction>
  );
}
