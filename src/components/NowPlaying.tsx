import { ChevronDown } from 'lucide-react';
import { useT } from '../i18n';
import { artistNames } from '../lib/format';
import { usePlayer } from '../store/player';
import { useUi } from '../store/ui';
import { LyricsView } from './RightPanel';
import { VideoSlot } from './VideoHost';

/** Vue lecture « plein écran » : grande vidéo + paroles. */
export function NowPlaying() {
  const track = usePlayer((s) => s.queue[s.index]);
  const context = usePlayer((s) => s.context);
  const setFullscreen = useUi((s) => s.setFullscreen);
  const t = useT();
  if (!track) return null;
  return (
    <div data-testid="now-playing" className="absolute inset-0 z-10 flex flex-col overflow-hidden bg-bg">
      {track.thumbnail && <img src={track.thumbnail} referrerPolicy="no-referrer" alt="" className="pointer-events-none absolute inset-0 size-full scale-110 object-cover opacity-15 blur-3xl" />}
      <div className="relative flex items-center justify-between px-6 py-4">
        <button aria-label={t.player.closeFullscreen} onClick={() => setFullscreen(false)} className="rounded-full p-2 text-muted hover:bg-raised hover:text-fg">
          <ChevronDown size={22} />
        </button>
        <span className="text-sm text-muted">{context?.label || t.common.nowPlaying}</span>
        <span className="w-10" />
      </div>
      <div className="relative grid min-h-0 flex-1 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-8 px-10 pb-8">
        <div className="flex min-h-0 flex-col justify-center">
          <VideoSlot id="full" priority={1} className="aspect-video w-full max-h-[70vh] rounded-xl bg-black shadow-2xl shadow-black/60" />
          <div className="mt-6 min-w-0">
            <h1 className="truncate font-display text-4xl font-bold tracking-tight">{track.title}</h1>
            <p className="mt-1 truncate text-lg text-muted">{artistNames(track.artists)}{track.album ? ` · ${track.album.name}` : ''}</p>
          </div>
        </div>
        <div className="min-h-0 overflow-y-auto rounded-xl bg-black/20">
          <LyricsView large />
        </div>
      </div>
    </div>
  );
}
