import { Play, Search as SearchIcon } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { MediaItem, SearchFilter } from '../../shared/types';
import { Cover } from '../components/Cover';
import { CardGrid, ShelfRow } from '../components/MediaCard';
import { Empty, ErrorState, RowsSkeleton } from '../components/States';
import { TrackList } from '../components/TrackList';
import { ytm } from '../lib/api';
import { itemRoute, playItem } from '../lib/play';
import { useAsync } from '../lib/useAsync';

const FILTERS: { key: SearchFilter; label: string }[] = [
  { key: 'all', label: 'Tout' },
  { key: 'songs', label: 'Titres' },
  { key: 'albums', label: 'Albums' },
  { key: 'artists', label: 'Artistes' },
  { key: 'playlists', label: 'Playlists' },
  { key: 'videos', label: 'Clips' },
];

const KIND: Record<string, string> = { artist: 'Artiste', album: 'Album', single: 'Single', playlist: 'Playlist', song: 'Titre', video: 'Clip' };

function TopResult({ item }: { item: MediaItem }) {
  const navigate = useNavigate();
  const route = itemRoute(item);
  return (
    <div
      data-testid="top-result"
      onClick={() => (route ? navigate(route) : playItem(item))}
      className="group relative flex h-full cursor-pointer flex-col gap-4 rounded-lg bg-raised p-5 transition-colors hover:bg-hover"
    >
      <Cover src={item.thumbnail} size={100} round={item.kind === 'artist'} className="size-24 shadow-xl" />
      <div>
        <div className="truncate font-display text-3xl font-bold">{item.title}</div>
        <div className="mt-1 text-sm text-muted">
          <span className="mr-2 rounded-full bg-bg/60 px-2.5 py-0.5 text-xs font-semibold text-fg">{KIND[item.kind]}</span>
          {item.subtitle}
        </div>
      </div>
      <button
        aria-label={`Lire ${item.title}`}
        onClick={(e) => {
          e.stopPropagation();
          playItem(item);
        }}
        className="absolute bottom-5 right-5 flex size-12 items-center justify-center rounded-full bg-accent text-black opacity-0 shadow-xl transition group-hover:opacity-100 focus:opacity-100"
      >
        <Play size={22} fill="currentColor" />
      </button>
    </div>
  );
}

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const filter = (params.get('f') as SearchFilter) || 'all';
  const res = useAsync(() => (q ? ytm.search(q, filter) : Promise.resolve(null)), [q, filter]);

  if (!q)
    return (
      <Empty icon={<SearchIcon size={40} />} title="Que voulez-vous écouter ?">
        Tapez un titre, un artiste ou un album dans la barre de recherche (Ctrl+K).
      </Empty>
    );

  const d = res.data;
  const nothing = d && !d.top && !d.songs.length && !d.albums.length && !d.artists.length && !d.playlists.length && !d.videos.length;
  return (
    <div className="px-6 pb-10">
      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Filtrer les résultats">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            role="tab"
            aria-selected={filter === f.key}
            data-testid={`filter-${f.key}`}
            onClick={() => setParams({ q, ...(f.key === 'all' ? {} : { f: f.key }) })}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${filter === f.key ? 'bg-fg text-bg' : 'bg-raised hover:bg-hover'}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {res.loading && <RowsSkeleton />}
      {res.error && <ErrorState message={`La recherche a échoué : ${res.error}`} onRetry={res.retry} />}
      {nothing && <Empty icon={<SearchIcon size={36} />} title={`Aucun résultat pour « ${q} »`}>Vérifiez l'orthographe ou essayez d'autres mots.</Empty>}

      {d && !res.loading && filter === 'all' && !nothing && (
        <div className="-mx-3">
          <div className="mb-8 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-6 px-3">
            {d.top ? (
              <section>
                <h2 className="mb-3 font-display text-xl font-bold">Meilleur résultat</h2>
                <TopResult item={d.top} />
              </section>
            ) : (
              <div />
            )}
            {d.songs.length > 0 && (
              <section data-testid="songs-section">
                <h2 className="mb-2 font-display text-xl font-bold">Titres</h2>
                <TrackList tracks={d.songs.slice(0, 5).map((s) => s.track!)} showAlbum={false} context={{ label: `Recherche · ${q}` }} />
              </section>
            )}
          </div>
          {d.artists.length > 0 && <ShelfRow shelf={{ title: 'Artistes', items: d.artists }} />}
          {d.albums.length > 0 && <ShelfRow shelf={{ title: 'Albums', items: d.albums }} />}
          {d.playlists.length > 0 && <ShelfRow shelf={{ title: 'Playlists', items: d.playlists }} />}
          {d.videos.length > 0 && <ShelfRow shelf={{ title: 'Clips', items: d.videos }} />}
        </div>
      )}

      {d && !res.loading && (filter === 'songs' || filter === 'videos') && (
        <TrackList tracks={(filter === 'songs' ? d.songs : d.videos).map((s) => s.track!)} context={{ label: `Recherche · ${q}` }} />
      )}
      {d && !res.loading && (filter === 'albums' || filter === 'artists' || filter === 'playlists') && (
        <div className="-mx-3">
          <CardGrid items={d[filter]} />
        </div>
      )}
    </div>
  );
}
