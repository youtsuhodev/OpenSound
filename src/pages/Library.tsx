import { Clock, Heart, Library as LibraryIcon, ListMusic, Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MediaItem } from '../../shared/types';
import { Cover } from '../components/Cover';
import { CardGrid } from '../components/MediaCard';
import { Empty } from '../components/States';
import { TrackList } from '../components/TrackList';
import { useLibrary } from '../store/library';
import { toast } from '../store/ui';

type Tab = 'playlists' | 'albums' | 'artists' | 'history';
const TABS: { key: Tab; label: string }[] = [
  { key: 'playlists', label: 'Playlists' },
  { key: 'albums', label: 'Albums' },
  { key: 'artists', label: 'Artistes' },
  { key: 'history', label: 'Historique' },
];

export default function LibraryPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('playlists');
  const { playlists, saved, artists, history, liked } = useLibrary();
  const create = useLibrary((s) => s.createPlaylist);
  const clearHistory = useLibrary((s) => s.clearHistory);

  const savedAlbums: MediaItem[] = saved.filter((s) => s.kind === 'album').map((s) => ({ kind: 'album', id: s.id, title: s.title, subtitle: s.subtitle, thumbnail: s.thumbnail }));
  const savedPlaylists: MediaItem[] = saved.filter((s) => s.kind === 'playlist').map((s) => ({ kind: 'playlist', id: s.id, title: s.title, subtitle: s.subtitle, thumbnail: s.thumbnail }));
  const artistItems: MediaItem[] = artists.map((a) => ({ kind: 'artist', id: a.id, title: a.name, subtitle: 'Artiste', thumbnail: a.thumbnail }));

  return (
    <div className="px-6 pb-10">
      <h1 className="mb-4 font-display text-3xl font-bold">Bibliothèque</h1>
      <div className="mb-6 flex gap-2" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            data-testid={`lib-tab-${t.key}`}
            onClick={() => setTab(t.key)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === t.key ? 'bg-fg text-bg' : 'bg-raised hover:bg-hover'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'playlists' && (
        <div className="-mx-3 grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
          <button
            onClick={() => {
              const id = create(`Ma playlist n° ${playlists.length + 1}`);
              toast('Playlist créée');
              navigate(`/my/${id}`);
            }}
            className="m-3 flex aspect-square flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line text-muted hover:border-fg hover:text-fg"
          >
            <Plus size={32} />
            <span className="text-sm font-semibold">Nouvelle playlist</span>
          </button>
          <div onClick={() => navigate('/liked')} className="cursor-pointer rounded-lg p-3 hover:bg-raised">
            <div className="flex aspect-square items-center justify-center rounded-md bg-gradient-to-br from-accent to-[#b8326b] text-white">
              <Heart size={48} fill="currentColor" />
            </div>
            <div className="mt-3 font-semibold">Titres likés</div>
            <div className="text-[13px] text-muted">{liked.length} titres</div>
          </div>
          {playlists.map((p) => (
            <div key={p.id} data-testid="library-playlist" onClick={() => navigate(`/my/${p.id}`)} className="cursor-pointer rounded-lg p-3 hover:bg-raised">
              {p.tracks[0] ? (
                <Cover src={p.tracks[0].thumbnail} size={180} className="aspect-square w-full" />
              ) : (
                <div className="flex aspect-square items-center justify-center rounded-md bg-raised text-faint">
                  <ListMusic size={48} />
                </div>
              )}
              <div className="mt-3 truncate font-semibold">{p.name}</div>
              <div className="text-[13px] text-muted">{p.tracks.length} titres</div>
            </div>
          ))}
          {savedPlaylists.length > 0 && <div className="col-span-full px-3 pt-4 text-sm font-semibold text-muted">Playlists enregistrées</div>}
          {savedPlaylists.length > 0 && (
            <div className="col-span-full">
              <CardGrid items={savedPlaylists} />
            </div>
          )}
        </div>
      )}

      {tab === 'albums' &&
        (savedAlbums.length ? (
          <div className="-mx-3">
            <CardGrid items={savedAlbums} />
          </div>
        ) : (
          <Empty icon={<LibraryIcon size={36} />} title="Aucun album enregistré">
            Ouvrez un album et cliquez sur le marque-page pour le garder ici.
          </Empty>
        ))}

      {tab === 'artists' &&
        (artistItems.length ? (
          <div className="-mx-3">
            <CardGrid items={artistItems} />
          </div>
        ) : (
          <Empty icon={<LibraryIcon size={36} />} title="Vous ne suivez aucun artiste">
            Sur la page d'un artiste, cliquez sur « S'abonner ».
          </Empty>
        ))}

      {tab === 'history' &&
        (history.length ? (
          <>
            <div className="mb-2 flex justify-end">
              <button onClick={() => window.confirm("Effacer tout l'historique d'écoute ?") && clearHistory()} className="text-sm font-semibold text-muted hover:text-fg">
                Effacer l'historique
              </button>
            </div>
            <div className="-mx-2">
              <TrackList tracks={history.map((h) => h.track)} context={{ label: 'Historique' }} />
            </div>
          </>
        ) : (
          <Empty icon={<Clock size={36} />} title="Aucune écoute récente" />
        ))}
    </div>
  );
}
