import { Heart, MoreHorizontal, Play } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import type { Track } from '../../shared/types';
import { useT } from '../i18n';
import { formatTime } from '../lib/format';
import { openMenuAt, trackMenu } from '../lib/menus';
import type { MenuEntry } from './ContextMenu';
import { useLibrary } from '../store/library';
import { usePlayer, type PlayContext } from '../store/player';
import { toast } from '../store/ui';
import { Cover } from './Cover';

export function LikeButton({ track, size = 16, always = false }: { track: Track; size?: number; always?: boolean }) {
  const liked = useLibrary((s) => s.liked.some((x) => x.videoId === track.videoId));
  const toggle = useLibrary((s) => s.toggleLike);
  const t = useT();
  return (
    <button
      aria-label={liked ? t.likes.remove : t.likes.add}
      aria-pressed={liked}
      title={liked ? t.likes.remove : t.likes.add}
      onClick={(e) => {
        e.stopPropagation();
        toast(toggle(track) ? t.likes.added : t.likes.removed);
      }}
      className={`p-1.5 rounded-full transition hover:scale-110 ${liked ? 'text-accent' : `text-muted hover:text-fg ${always ? '' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'}`}`}
    >
      <Heart size={size} fill={liked ? 'currentColor' : 'none'} />
    </button>
  );
}

/** Petite animation « en cours de lecture ». */
export function Equalizer() {
  const t = useT();
  return (
    <span className="flex h-3.5 items-end gap-[2px]" aria-label={t.common.nowPlaying}>
      {[0, 0.2, 0.4].map((d) => (
        <span key={d} className="eq-bar w-[3px] h-full rounded-sm bg-accent" style={{ animationDelay: `${d}s` }} />
      ))}
    </span>
  );
}

interface RowProps {
  track: Track;
  index: number;
  onPlay: () => void;
  showCover?: boolean;
  showAlbum?: boolean;
  numbered?: boolean;
  extraMenu?: MenuEntry[];
}

export function TrackRow({ track, index, onPlay, showCover = true, showAlbum = true, extraMenu }: RowProps) {
  const navigate = useNavigate();
  const isCurrent = usePlayer((s) => s.queue[s.index]?.videoId === track.videoId);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const t = useT();
  const menu = (e: React.MouseEvent) => openMenuAt(e, trackMenu(track, navigate, extraMenu));

  return (
    <div
      role="row"
      data-testid="track-row"
      data-video-id={track.videoId}
      onDoubleClick={onPlay}
      onContextMenu={menu}
      className={`group grid items-center gap-3 rounded-md px-2 py-1.5 hover:bg-hover ${
        showAlbum ? 'grid-cols-[2rem_minmax(0,4fr)_minmax(0,3fr)_auto]' : 'grid-cols-[2rem_minmax(0,1fr)_auto]'
      }`}
    >
      <div className="flex justify-center text-sm text-muted tabular-nums">
        <span className={`group-hover:hidden ${isCurrent ? 'text-accent' : ''}`}>{isCurrent && isPlaying ? <Equalizer /> : index + 1}</span>
        <button aria-label={t.common.playItem(track.title)} onClick={onPlay} className="hidden group-hover:block text-fg">
          <Play size={15} fill="currentColor" />
        </button>
      </div>

      <div className="flex min-w-0 items-center gap-3">
        {showCover && <Cover src={track.thumbnail} size={40} className="size-10" />}
        <div className="min-w-0">
          <div className={`truncate text-[15px] ${isCurrent ? 'text-accent' : ''}`} title={track.title}>
            {track.title}
          </div>
          <div className="truncate text-[13px] text-muted">
            {track.isVideo && <span className="mr-1.5 rounded bg-hover px-1 text-[10px] font-semibold text-muted">{t.common.clip}</span>}
            {track.artists.length ? (
              track.artists.map((a, i) => (
                <span key={i}>
                  {i > 0 && ', '}
                  {a.id ? (
                    <Link to={`/artist/${a.id}`} onClick={(e) => e.stopPropagation()} className="hover:text-fg hover:underline">
                      {a.name}
                    </Link>
                  ) : (
                    a.name
                  )}
                </span>
              ))
            ) : (
              t.common.unknownArtist
            )}
          </div>
        </div>
      </div>

      {showAlbum && (
        <div className="truncate text-sm text-muted">
          {track.album?.id ? (
            <Link to={`/album/${track.album.id}`} className="hover:text-fg hover:underline">
              {track.album.name}
            </Link>
          ) : (
            track.album?.name
          )}
        </div>
      )}

      <div className="flex items-center gap-1">
        <LikeButton track={track} />
        <span className="w-12 text-right text-sm text-muted tabular-nums">{track.duration ? formatTime(track.duration) : ''}</span>
        <button aria-label={t.common.moreOptions} onClick={menu} className="p-1.5 text-muted opacity-0 hover:text-fg group-hover:opacity-100 focus:opacity-100">
          <MoreHorizontal size={18} />
        </button>
      </div>
    </div>
  );
}

interface ListProps {
  tracks: Track[];
  context?: PlayContext;
  showCover?: boolean;
  showAlbum?: boolean;
  numbered?: boolean;
  /** menu supplémentaire par ligne (ex. retirer de la playlist) */
  extraMenu?: (t: Track, i: number) => MenuEntry[];
  /** lecture personnalisée (sinon toute la liste depuis le titre cliqué) */
  onPlay?: (i: number) => void;
}

export function TrackList({ tracks, context, showCover = true, showAlbum = true, numbered, extraMenu, onPlay }: ListProps) {
  const playTracks = usePlayer((s) => s.playTracks);
  return (
    <div role="table" className="flex flex-col">
      {tracks.map((t, i) => (
        <TrackRow
          key={`${t.videoId}-${i}`}
          track={t}
          index={i}
          numbered={numbered}
          showCover={showCover}
          showAlbum={showAlbum}
          extraMenu={extraMenu?.(t, i)}
          onPlay={() => (onPlay ? onPlay(i) : playTracks(tracks, i, { context }))}
        />
      ))}
    </div>
  );
}
