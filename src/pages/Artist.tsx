import { Play, Radio, Shuffle } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { ShelfRow } from '../components/MediaCard';
import { ErrorState, Spinner } from '../components/States';
import { TrackList } from '../components/TrackList';
import { useT } from '../i18n';
import { ytm } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { toast } from '../store/ui';

function Banner({ src }: { src: string }) {
  // Le serveur d'images limite parfois le débit : un second essai suffit en général.
  const [tries, setTries] = useState(0);
  if (tries > 2) return null;
  return (
    <img
      key={tries}
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setTimeout(() => setTries((t) => t + 1), 800)}
      className="absolute inset-0 size-full object-cover object-[center_25%]"
    />
  );
}

export default function ArtistPage() {
  const { id = '' } = useParams();
  const { data: a, error, loading, retry } = useAsync(() => ytm.artist(id), [id]);
  const following = useLibrary((s) => s.artists.some((x) => x.id === id));
  const toggleFollow = useLibrary((s) => s.toggleFollow);
  const [bio, setBio] = useState(false);
  const t = useT();
  const player = usePlayer.getState();

  if (loading) return <Spinner />;
  if (error || !a) return <ErrorState message={t.artist.notFound(error || '')} onRetry={retry} />;
  const ctx = { label: t.context.artist(a.name), link: `/artist/${id}` };

  return (
    <div className="pb-10">
      <div className="relative -mt-16 flex h-80 items-end overflow-hidden">
        {a.thumbnail && <Banner src={a.thumbnail} />}
        <div className="absolute inset-0 bg-gradient-to-t from-panel via-panel/50 to-black/20" />
        <div className="relative px-6 pb-6">
          {a.audience && <div className="text-sm font-semibold text-fg/80">{a.audience}</div>}
          <h1 data-testid="page-title" className="font-display text-6xl font-extrabold tracking-tight drop-shadow-lg">
            {a.name}
          </h1>
        </div>
      </div>
      <div className="flex items-center gap-3 px-6 py-4">
        <button
          data-testid="collection-play"
          aria-label={t.common.play}
          onClick={() => (a.shufflePlaylistId ? player.playPlaylistId(a.shufflePlaylistId, ctx, false, a.shuffleVideoId) : player.playTracks(a.topSongs, 0, { context: ctx }))}
          className="flex size-14 items-center justify-center rounded-full bg-accent text-black shadow-lg transition hover:scale-105 hover:bg-accent-strong"
        >
          <Play size={24} fill="currentColor" className="ml-1" />
        </button>
        <button aria-label={t.artist.shufflePopular} title={t.common.shuffle} onClick={() => player.playTracks(a.topSongs, 0, { context: ctx, shuffle: true })} className="rounded-full p-2.5 text-muted hover:text-fg">
          <Shuffle size={24} />
        </button>
        {a.radioPlaylistId && (
          <button
            onClick={() => player.playPlaylistId(a.radioPlaylistId!, { label: t.context.radio(a.name), link: `/artist/${id}` }, false, a.radioVideoId)}
            className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-1.5 text-sm font-semibold hover:border-fg"
          >
            <Radio size={16} /> {t.artist.radio}
          </button>
        )}
        <button
          data-testid="follow"
          aria-pressed={following}
          onClick={() => toast(toggleFollow({ id, name: a.name, thumbnail: a.thumbnail }) ? t.artist.followed(a.name) : t.artist.unfollowed(a.name))}
          className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${following ? 'border-accent text-accent' : 'border-line hover:border-fg'}`}
        >
          {following ? t.artist.following : t.artist.follow}
        </button>
      </div>

      {a.topSongs.length > 0 && (
        <section className="px-4">
          <h2 className="mb-2 px-2 font-display text-xl font-bold">{t.artist.popular}</h2>
          <TrackList tracks={a.topSongs} context={ctx} />
        </section>
      )}
      <div className="mt-8 px-3">
        {a.shelves.map((s, i) => (
          <ShelfRow key={i} shelf={s} />
        ))}
      </div>
      {a.description && (
        <section className="px-6">
          <h2 className="mb-2 font-display text-xl font-bold">{t.artist.about}</h2>
          <p className={`max-w-3xl whitespace-pre-line text-sm text-muted ${bio ? '' : 'line-clamp-4'}`}>{a.description}</p>
          <button onClick={() => setBio(!bio)} className="mt-1 text-sm font-semibold hover:underline">
            {bio ? t.artist.less : t.artist.more}
          </button>
        </section>
      )}
    </div>
  );
}
