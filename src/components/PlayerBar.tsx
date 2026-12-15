import {
  Check,
  Loader2,
  Maximize2,
  MicVocal,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
  ListMusic,
  PictureInPicture2,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useT } from '../i18n';
import { formatTime } from '../lib/format';
import { openMenuAt, trackMenu } from '../lib/menus';
import { RATES, usePlayer } from '../store/player';
import { useUi } from '../store/ui';
import { bridge } from '../lib/api';
import { Cover } from './Cover';
import { LikeButton } from './TrackList';

function Btn({ label, onClick, active, children, disabled }: { label: string; onClick: () => void; active?: boolean; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={`relative rounded-full p-2 transition disabled:opacity-30 ${active ? 'text-accent' : 'text-muted hover:text-fg'}`}
    >
      {children}
      {active && <span className="absolute bottom-0 left-1/2 size-1 -translate-x-1/2 rounded-full bg-accent" />}
    </button>
  );
}

function SeekBar() {
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const seek = usePlayer((s) => s.seek);
  const [drag, setDrag] = useState<number | null>(null);
  const t = useT();
  const value = drag ?? position;
  const pct = duration ? (value / duration) * 100 : 0;
  return (
    <div className="flex w-full items-center gap-2 text-xs text-muted tabular-nums">
      <span className="w-10 text-right" data-testid="position">{formatTime(value)}</span>
      <input
        type="range"
        aria-label={t.player.seek}
        className="slider flex-1"
        min={0}
        max={duration || 1}
        step={0.5}
        value={Math.min(value, duration || 1)}
        style={{ '--pct': `${pct}%` } as React.CSSProperties}
        onChange={(e) => setDrag(Number(e.target.value))}
        onMouseUp={() => {
          if (drag !== null) seek(drag);
          setDrag(null);
        }}
        onKeyUp={() => {
          if (drag !== null) seek(drag);
          setDrag(null);
        }}
        disabled={!duration}
      />
      <span className="w-10" data-testid="duration">{formatTime(duration)}</span>
    </div>
  );
}

function VolumeControl() {
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const setVolume = usePlayer((s) => s.setVolume);
  const toggleMute = usePlayer((s) => s.toggleMute);
  const t = useT();
  const v = muted ? 0 : volume;
  const Icon = v === 0 ? VolumeX : v < 0.5 ? Volume1 : Volume2;
  return (
    <div className="flex items-center gap-1">
      <Btn label={muted ? t.player.unmute : t.player.mute} onClick={toggleMute}>
        <Icon size={18} />
      </Btn>
      <input
        type="range"
        aria-label={t.player.volume}
        className="slider w-24"
        min={0}
        max={1}
        step={0.01}
        value={v}
        style={{ '--pct': `${v * 100}%` } as React.CSSProperties}
        onChange={(e) => setVolume(Number(e.target.value))}
      />
    </div>
  );
}

/** Vitesse de lecture : le bouton affiche la vitesse, un clic ouvre la liste. */
function SpeedControl() {
  const rate = usePlayer((s) => s.rate);
  const setRate = usePlayer((s) => s.setRate);
  const t = useT();
  const label = `${t.speed.label} (${t.speed.value(rate)})`;
  return (
    <button
      data-testid="speed"
      aria-label={label}
      title={label}
      aria-haspopup="menu"
      onClick={(e) =>
        openMenuAt(
          e,
          RATES.map((r) => ({
            label: r === 1 ? `${t.speed.value(r)} (${t.speed.normal})` : t.speed.value(r),
            icon: r === rate ? <Check /> : undefined,
            onClick: () => setRate(r),
          })),
        )
      }
      className={`min-w-10 rounded-full px-1.5 py-2 text-xs font-semibold tabular-nums transition ${rate !== 1 ? 'text-accent' : 'text-muted hover:text-fg'}`}
    >
      {t.speed.value(rate)}
    </button>
  );
}

export function PlayerBar() {
  const navigate = useNavigate();
  const track = usePlayer((s) => s.queue[s.index]);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const want = usePlayer((s) => s.want);
  const buffering = usePlayer((s) => s.buffering);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const p = usePlayer.getState();
  const panel = useUi((s) => s.panel);
  const setPanel = useUi((s) => s.setPanel);
  const fullscreen = useUi((s) => s.fullscreen);
  const setFullscreen = useUi((s) => s.setFullscreen);
  const t = useT();

  return (
    <footer data-testid="player-bar" className="grid h-[84px] grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)] items-center gap-4 border-t border-line bg-panel px-4">
      <div className="flex min-w-0 items-center gap-3">
        {track ? (
          <>
            <button onClick={() => setFullscreen(!fullscreen)} aria-label={t.player.openFullscreen} className="shrink-0">
              <Cover src={track.thumbnail} size={56} className="size-14" />
            </button>
            <div className="min-w-0" onContextMenu={(e) => openMenuAt(e, trackMenu(track, navigate))}>
              <div className="truncate text-sm font-semibold" data-testid="now-title" title={track.title}>
                {track.title}
              </div>
              <div className="truncate text-xs text-muted" data-testid="now-artist">
                {track.artists.map((a, i) => (
                  <span key={i}>
                    {i > 0 && ', '}
                    {a.id ? (
                      <Link to={`/artist/${a.id}`} className="hover:text-fg hover:underline">
                        {a.name}
                      </Link>
                    ) : (
                      a.name
                    )}
                  </span>
                ))}
              </div>
            </div>
            <LikeButton track={track} always />
          </>
        ) : (
          <span className="text-sm text-faint">{t.player.noTrack}</span>
        )}
      </div>

      <div className="flex flex-col items-center gap-1">
        <div className="flex items-center gap-2">
          <Btn label={shuffle ? t.player.shuffleOff : t.player.shuffleOn} active={shuffle} onClick={p.toggleShuffle}>
            <Shuffle size={18} />
          </Btn>
          <Btn label={t.player.previous} onClick={p.prev} disabled={!track}>
            <SkipBack size={20} fill="currentColor" />
          </Btn>
          <button
            aria-label={want ? t.common.pause : t.common.play}
            data-testid="play-toggle"
            onClick={p.toggle}
            disabled={!track}
            className="mx-1 flex size-10 items-center justify-center rounded-full bg-fg text-bg transition hover:scale-105 disabled:opacity-40"
          >
            {want && (buffering || !isPlaying) ? (
              <Loader2 size={20} className="animate-spin" />
            ) : want ? (
              <Pause size={20} fill="currentColor" />
            ) : (
              <Play size={20} fill="currentColor" className="ml-0.5" />
            )}
          </button>
          <Btn label={t.player.next} onClick={() => p.next(false)} disabled={!track}>
            <SkipForward size={20} fill="currentColor" />
          </Btn>
          <Btn
            label={repeat === 'off' ? t.player.repeatAll : repeat === 'all' ? t.player.repeatOne : t.player.repeatOff}
            active={repeat !== 'off'}
            onClick={p.cycleRepeat}
          >
            {repeat === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
          </Btn>
        </div>
        <SeekBar />
      </div>

      <div className="flex items-center justify-end gap-1">
        <Btn label={t.player.lyrics} active={panel === 'lyrics'} onClick={() => setPanel(panel === 'lyrics' ? 'queue' : 'lyrics')}>
          <MicVocal size={18} />
        </Btn>
        <Btn label={t.player.queue} active={panel === 'queue'} onClick={() => setPanel('queue')}>
          <ListMusic size={18} />
        </Btn>
        <SpeedControl />
        <VolumeControl />
        <Btn label={t.player.miniPlayer} onClick={() => bridge().window.mini('toggle')}>
          <PictureInPicture2 size={17} />
        </Btn>
        <Btn label={fullscreen ? t.player.exitFullscreen : t.player.fullscreen} active={fullscreen} onClick={() => setFullscreen(!fullscreen)} disabled={!track}>
          <Maximize2 size={17} />
        </Btn>
      </div>
    </footer>
  );
}
