import { Maximize2, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { NowPlaying, PlayerCommand } from '../../shared/types';
import { setUiLanguage, useT } from '../i18n';
import { bridge } from '../lib/api';
import { artistNames, formatTime } from '../lib/format';
import { Cover } from './Cover';

const drag = { WebkitAppRegion: 'drag' } as React.CSSProperties;
const noDrag = { WebkitAppRegion: 'no-drag' } as React.CSSProperties;

const send = (c: PlayerCommand) => bridge().player.command(c);

function IconBtn({ label, onClick, children, testId }: { label: string; onClick: () => void; children: React.ReactNode; testId?: string }) {
  return (
    <button aria-label={label} title={label} data-testid={testId} onClick={onClick} style={noDrag} className="rounded-full p-1.5 text-muted transition hover:bg-hover hover:text-fg">
      {children}
    </button>
  );
}

export function MiniPlayer() {
  const t = useT();
  const [np, setNp] = useState<NowPlaying | null>(null);
  const [receivedAt, setReceivedAt] = useState(0);
  const [, setNow] = useState(0);

  useEffect(() => {
    const apply = (s: NowPlaying | null) => {
      if (!s) return;
      setUiLanguage(s.lang);
      setNp(s);
      setReceivedAt(Date.now());
    };
    bridge().player.getState().then(apply);
    return bridge().player.onState(apply);
  }, []);

  // La position n'arrive qu'une fois par seconde : on avance la barre entre deux.
  useEffect(() => {
    if (!np?.playing) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [np?.playing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        send({ type: 'toggle' });
      } else if (e.key === 'Escape') bridge().window.mini('close');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const track = np?.track;
  const duration = np?.duration || track?.duration || 0;
  const position = np ? Math.min(duration || Infinity, np.position + (np.playing ? (Date.now() - receivedAt) / 1000 : 0)) : 0;
  const pct = duration ? (position / duration) * 100 : 0;

  return (
    <div data-testid="mini-player" style={drag} className="flex h-full bg-panel">
      <Cover src={track?.thumbnail} size={128} className="size-32 rounded-none" />
      <div className="flex min-w-0 flex-1 flex-col justify-between py-2 pl-3 pr-2">
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1 pt-0.5">
            <div data-testid="mini-title" className="truncate text-sm font-semibold" title={track?.title}>
              {track ? track.title : t.player.noTrack}
            </div>
            {track && <div className="truncate text-xs text-muted">{artistNames(track.artists)}</div>}
          </div>
          <IconBtn label={t.player.openMain} onClick={() => bridge().window.showMain()}>
            <Maximize2 size={14} />
          </IconBtn>
          <IconBtn label={t.common.close} testId="mini-close" onClick={() => bridge().window.mini('close')}>
            <X size={14} />
          </IconBtn>
        </div>

        <div className="flex items-center justify-center gap-2">
          <IconBtn label={t.player.previous} onClick={() => send({ type: 'prev' })}>
            <SkipBack size={18} fill="currentColor" />
          </IconBtn>
          <button
            aria-label={np?.want ? t.common.pause : t.common.play}
            data-testid="mini-toggle"
            disabled={!track}
            onClick={() => send({ type: 'toggle' })}
            style={noDrag}
            className="flex size-9 items-center justify-center rounded-full bg-fg text-bg transition hover:scale-105 disabled:opacity-40"
          >
            {np?.want ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
          </button>
          <IconBtn label={t.player.next} testId="mini-next" onClick={() => send({ type: 'next' })}>
            <SkipForward size={18} fill="currentColor" />
          </IconBtn>
        </div>

        <div className="flex items-center gap-2 text-[10px] text-faint tabular-nums">
          <span className="w-7 text-right">{formatTime(position)}</span>
          <div
            role="slider"
            aria-label={t.player.seek}
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={Math.round(position)}
            style={noDrag}
            className="group relative h-3 flex-1 cursor-pointer"
            onClick={(e) => {
              if (!duration) return;
              const r = e.currentTarget.getBoundingClientRect();
              send({ type: 'seek', to: ((e.clientX - r.left) / r.width) * duration });
            }}
          >
            <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-hover">
              <div className="h-full rounded-full bg-fg group-hover:bg-accent" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <span className="w-7">{formatTime(duration)}</span>
        </div>
      </div>
    </div>
  );
}
