import { Play } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Cover } from '../components/Cover';
import { ShelfRow } from '../components/MediaCard';
import { ErrorState } from '../components/States';
import type { Shelf } from '../../shared/types';
import { useT } from '../i18n';
import { ytm } from '../lib/api';
import { greeting } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';

function QuickTile({ title, image, onOpen, onPlay, testId }: { title: string; image?: React.ReactNode; onOpen: () => void; onPlay: () => void; testId?: string }) {
  const t = useT();
  return (
    <div data-testid={testId} onClick={onOpen} className="group flex h-16 cursor-pointer items-center gap-3 overflow-hidden rounded-md bg-white/[0.06] pr-3 transition-colors hover:bg-white/[0.12]">
      {image}
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</span>
      <button
        aria-label={t.common.playItem(title)}
        onClick={(e) => {
          e.stopPropagation();
          onPlay();
        }}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-black opacity-0 shadow-lg transition group-hover:opacity-100 focus:opacity-100"
      >
        <Play size={16} fill="currentColor" />
      </button>
    </div>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const history = useLibrary((s) => s.history);
  const liked = useLibrary((s) => s.liked);
  const playlists = useLibrary((s) => s.playlists);
  const releases = useLibrary((s) => s.releases.found);
  const releaseAlerts = useLibrary((s) => s.settings.releaseAlerts);
  const player = usePlayer.getState();
  const home = useAsync(() => ytm.home(), []);
  const t = useT();

  const recent = history.slice(0, 6);
  const newReleases: Shelf | null =
    releaseAlerts && releases.length
      ? {
          title: t.releases.shelfTitle,
          items: releases.map((r) => ({ kind: r.kind, id: r.id, title: r.title, subtitle: [r.artistName, r.year].filter(Boolean).join(' • '), thumbnail: r.thumbnail })),
        }
      : null;
  return (
    <div className="pb-10">
      <div className="bg-gradient-to-b from-accent/15 to-transparent px-6 pb-4 pt-2">
        <h1 className="font-display text-3xl font-bold tracking-tight">{greeting()}</h1>
        <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-3">
          {liked.length > 0 && (
            <QuickTile
              testId="tile-liked"
              title={t.nav.liked}
              image={<span className="flex size-16 shrink-0 items-center justify-center bg-gradient-to-br from-accent to-[#b8326b] text-xl text-white">♥</span>}
              onOpen={() => navigate('/liked')}
              onPlay={() => player.playTracks(liked, 0, { context: { label: t.nav.liked, link: '/liked' } })}
            />
          )}
          {playlists.slice(0, 2).map((p) => (
            <QuickTile
              key={p.id}
              title={p.name}
              image={<Cover src={p.tracks[0]?.thumbnail} size={64} className="size-16 rounded-none" />}
              onOpen={() => navigate(`/my/${p.id}`)}
              onPlay={() => player.playTracks(p.tracks, 0, { context: { label: t.context.playlist(p.name), link: `/my/${p.id}` } })}
            />
          ))}
          {recent.map((h) => (
            <QuickTile
              key={h.track.videoId}
              testId="tile-recent"
              title={h.track.title}
              image={<Cover src={h.track.thumbnail} size={64} className="size-16 rounded-none" />}
              onOpen={() => player.playRadio(h.track)}
              onPlay={() => player.playRadio(h.track)}
            />
          ))}
        </div>
        {!recent.length && !liked.length && (
          <p className="mt-2 text-sm text-muted">{t.home.startHint}</p>
        )}
      </div>

      <div className="px-3 pt-4">
        {newReleases && <ShelfRow shelf={newReleases} />}
        {home.loading && (
          <div className="space-y-8 px-3">
            {[0, 1].map((k) => (
              <div key={k}>
                <div className="skeleton mb-4 h-6 w-48" />
                <div className="flex gap-6">
                  {Array.from({ length: 6 }, (_, i) => (
                    <div key={i} className="skeleton size-40 shrink-0" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        {home.error && <ErrorState message={t.home.loadFailed(home.error)} onRetry={home.retry} />}
        {home.data?.map((s, i) => <ShelfRow key={`${s.title}-${i}`} shelf={s} />)}
      </div>
    </div>
  );
}
