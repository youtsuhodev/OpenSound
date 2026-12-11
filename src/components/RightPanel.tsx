import { GripVertical, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Lyrics, Track } from '../../shared/types';
import { useT } from '../i18n';
import { getLyrics } from '../lib/api';
import { artistNames } from '../lib/format';
import { openMenuAt, removeEntry, trackMenu } from '../lib/menus';
import { usePlayer } from '../store/player';
import { useUi } from '../store/ui';
import { Cover } from './Cover';
import { Equalizer } from './TrackList';
import { VideoSlot } from './VideoHost';

function QueueItem({ track, index, current, onDragStart, onDrop }: { track: Track; index: number; current: boolean; onDragStart: () => void; onDrop: () => void }) {
  const navigate = useNavigate();
  const p = usePlayer.getState();
  const isPlaying = usePlayer((s) => s.isPlaying);
  const [over, setOver] = useState(false);
  const t = useT();
  return (
    <div
      data-testid="queue-item"
      draggable={!current}
      onDragStart={onDragStart}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={() => {
        setOver(false);
        onDrop();
      }}
      onContextMenu={(e) => openMenuAt(e, trackMenu(track, navigate, current ? [] : [removeEntry(t.menu.removeFromQueue, () => p.removeFromQueue(index))]))}
      className={`group flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-hover ${over ? 'ring-1 ring-accent' : ''}`}
    >
      {!current && <GripVertical size={14} className="shrink-0 cursor-grab text-faint opacity-0 group-hover:opacity-100" />}
      <button onClick={() => p.jumpTo(index)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={t.common.playItem(track.title)}>
        <Cover src={track.thumbnail} size={40} className="size-10" />
        <div className="min-w-0 flex-1">
          <div className={`truncate text-sm ${current ? 'text-accent' : ''}`}>{track.title}</div>
          <div className="truncate text-xs text-muted">{artistNames(track.artists)}</div>
        </div>
      </button>
      {current && isPlaying && <Equalizer />}
      {!current && (
        <button aria-label={t.queue.removeTrack(track.title)} onClick={() => p.removeFromQueue(index)} className="p-1 text-muted opacity-0 hover:text-fg group-hover:opacity-100">
          <X size={15} />
        </button>
      )}
    </div>
  );
}

function QueueView() {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const context = usePlayer((s) => s.context);
  const radioLoading = usePlayer((s) => s.radioLoading);
  const p = usePlayer.getState();
  const dragFrom = useRef<number | null>(null);
  const t = useT();
  const upcoming = queue.slice(index + 1);

  if (index < 0) return <p className="px-4 py-8 text-center text-sm text-muted">{t.queue.empty}</p>;
  return (
    <div className="px-2 pb-4" data-testid="queue">
      <h3 className="px-2 pb-1 pt-3 text-xs font-semibold uppercase text-faint">{t.queue.nowPlaying}</h3>
      <QueueItem track={queue[index]} index={index} current onDragStart={() => {}} onDrop={() => {}} />
      <div className="flex items-center justify-between px-2 pb-1 pt-4">
        <h3 className="text-xs font-semibold uppercase text-faint">
          {t.queue.upNext}{context && <span className="normal-case font-normal"> · {context.link ? <Link to={context.link} className="hover:underline">{context.label}</Link> : context.label}</span>}
        </h3>
        {upcoming.length > 0 && (
          <button onClick={p.clearUpcoming} className="text-xs font-semibold text-muted hover:text-fg">
            {t.queue.clear}
          </button>
        )}
      </div>
      {upcoming.map((t, i) => {
        const real = index + 1 + i;
        return (
          <QueueItem
            key={`${t.videoId}-${real}`}
            track={t}
            index={real}
            current={false}
            onDragStart={() => (dragFrom.current = real)}
            onDrop={() => {
              if (dragFrom.current !== null) p.moveInQueue(dragFrom.current, real);
              dragFrom.current = null;
            }}
          />
        );
      })}
      {!upcoming.length && !radioLoading && <p className="px-2 py-3 text-sm text-muted">{t.queue.nothing}</p>}
      {radioLoading && <p className="px-2 py-3 text-sm text-muted">{t.queue.radioLoading}</p>}
    </div>
  );
}

export function LyricsView({ large = false }: { large?: boolean }) {
  const track = usePlayer((s) => s.queue[s.index]);
  const position = usePlayer((s) => s.position);
  const seek = usePlayer((s) => s.seek);
  const [state, setState] = useState<{ id?: string; lyrics?: Lyrics | null; loading: boolean; error?: string }>({ loading: false });
  const box = useRef<HTMLDivElement>(null);
  const userScrolled = useRef(0);
  const t = useT();

  useEffect(() => {
    if (!track) return;
    let alive = true;
    setState({ id: track.videoId, loading: true });
    getLyrics(track).then(
      (lyrics) => alive && setState({ id: track.videoId, lyrics, loading: false }),
      (e: Error) => alive && setState({ id: track.videoId, loading: false, error: e.message }),
    );
    return () => {
      alive = false;
    };
    // Recharger seulement quand le titre change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track?.videoId]);

  const synced = state.lyrics?.synced;
  const active = useMemo(() => {
    if (!synced?.length) return -1;
    let i = -1;
    for (let k = 0; k < synced.length; k++) if (synced[k].time <= position + 0.3) i = k;
    return i;
  }, [synced, position]);

  // Défilement automatique, sauf si l'utilisateur vient de faire défiler.
  useEffect(() => {
    if (active < 0 || Date.now() - userScrolled.current < 4000) return;
    const el = box.current?.querySelector<HTMLElement>(`[data-line="${active}"]`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [active]);

  if (!track) return <p className="px-4 py-8 text-center text-sm text-muted">{t.lyrics.noTrack}</p>;
  if (state.loading) return <p className="px-4 py-8 text-center text-sm text-muted">{t.lyrics.loading}</p>;
  if (state.error) return <p className="px-4 py-8 text-center text-sm text-muted">{t.lyrics.unavailable(state.error)}</p>;
  const l = state.lyrics;
  if (!l || (!l.synced?.length && !l.plain)) {
    return <p className="px-4 py-8 text-center text-sm text-muted" data-testid="lyrics-none">{l?.instrumental ? t.lyrics.instrumental : t.lyrics.none}</p>;
  }

  const size = large ? 'text-3xl leading-snug' : 'text-lg leading-snug';
  return (
    <div ref={box} data-testid="lyrics" onWheel={() => (userScrolled.current = Date.now())} className={`px-5 py-4 font-bold ${size}`}>
      {synced?.length
        ? synced.map((line, i) => (
            <button
              key={i}
              data-line={i}
              data-time={line.time}
              onClick={() => seek(line.time)}
              className={`lyric-line block w-full py-1.5 text-left ${i === active ? 'text-fg' : i < active ? 'text-faint' : 'text-muted/70'} hover:text-fg`}
            >
              {line.text || <span className="tracking-[0.3em] text-faint">···</span>}
            </button>
          ))
        : l.plain!.split('\n').map((line, i) => (
            <p key={i} className="py-1 text-muted">
              {line || ' '}
            </p>
          ))}
      <p className="mt-6 text-xs font-normal text-faint">{t.lyrics.source(l.source)}</p>
    </div>
  );
}

export function RightPanel() {
  const track = usePlayer((s) => s.queue[s.index]);
  const panel = useUi((s) => s.panel);
  const setPanel = useUi((s) => s.setPanel);
  const fullscreen = useUi((s) => s.fullscreen);
  const t = useT();
  if (!track || fullscreen) return null;
  return (
    <aside data-testid="right-panel" className="flex w-[340px] shrink-0 flex-col overflow-hidden border-l border-line bg-panel">
      <div className="p-3 pb-2">
        {/* Le lecteur YouTube vient se placer sur cet emplacement (≥ 200 px de haut). */}
        <VideoSlot id="panel" className="h-[200px] w-full rounded-lg bg-black" />
        <div className="mt-3 min-w-0">
          <div className="truncate font-display text-lg font-bold">{track.title}</div>
          <div className="truncate text-sm text-muted">{artistNames(track.artists)}</div>
        </div>
      </div>
      <div className="flex gap-1 border-b border-line px-3" role="tablist">
        {(['queue', 'lyrics'] as const).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={panel === k}
            onClick={() => setPanel(k)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold ${panel === k ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'}`}
          >
            {k === 'queue' ? t.player.queue : t.player.lyrics}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{panel === 'queue' ? <QueueView /> : <LyricsView />}</div>
    </aside>
  );
}
