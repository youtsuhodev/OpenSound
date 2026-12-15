import { Clock, Download, Heart, Library as LibraryIcon, ListMusic, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MediaItem } from '../../shared/types';
import { Cover } from '../components/Cover';
import { CardGrid } from '../components/MediaCard';
import { SmartIcon } from '../components/SmartIcon';
import { Empty } from '../components/States';
import { TrackList } from '../components/TrackList';
import { useT } from '../i18n';
import { SMART_IDS, smartTracks } from '../lib/smart';
import { useLibrary } from '../store/library';
import { toast, useUi } from '../store/ui';

type Tab = 'playlists' | 'albums' | 'artists' | 'history';
const TABS: Tab[] = ['playlists', 'albums', 'artists', 'history'];

export default function LibraryPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('playlists');
  const { playlists, saved, artists, history, liked, stats } = useLibrary();
  const smartCounts = useMemo(
    () => Object.fromEntries(SMART_IDS.map((id) => [id, smartTracks(id, { liked, playlists, stats }).length])),
    [liked, playlists, stats],
  );
  const create = useLibrary((s) => s.createPlaylist);
  const clearHistory = useLibrary((s) => s.clearHistory);
  const t = useT();

  const savedAlbums: MediaItem[] = saved.filter((s) => s.kind === 'album').map((s) => ({ kind: 'album', id: s.id, title: s.title, subtitle: s.subtitle, thumbnail: s.thumbnail }));
  const savedPlaylists: MediaItem[] = saved.filter((s) => s.kind === 'playlist').map((s) => ({ kind: 'playlist', id: s.id, title: s.title, subtitle: s.subtitle, thumbnail: s.thumbnail }));
  const artistItems: MediaItem[] = artists.map((a) => ({ kind: 'artist', id: a.id, title: a.name, subtitle: t.kinds.artist, thumbnail: a.thumbnail }));

  return (
    <div className="px-6 pb-10">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h1 className="font-display text-3xl font-bold">{t.library.title}</h1>
        <button
          data-testid="import-playlist"
          onClick={() => useUi.getState().setImportOpen(true)}
          className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-1.5 text-sm font-semibold hover:border-fg"
        >
          <Download size={16} /> {t.importer.button}
        </button>
      </div>
      <div className="mb-6 flex gap-2" role="tablist">
        {TABS.map((key) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            data-testid={`lib-tab-${key}`}
            onClick={() => setTab(key)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === key ? 'bg-fg text-bg' : 'bg-raised hover:bg-hover'}`}
          >
            {t.library.tabs[key]}
          </button>
        ))}
      </div>

      {tab === 'playlists' && (
        <div className="-mx-3 grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
          <button
            onClick={() => {
              const id = create(t.playlist.defaultName(playlists.length + 1));
              toast(t.playlist.created);
              navigate(`/my/${id}`);
            }}
            className="m-3 flex aspect-square flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line text-muted hover:border-fg hover:text-fg"
          >
            <Plus size={32} />
            <span className="text-sm font-semibold">{t.playlist.newPlaylist}</span>
          </button>
          <div onClick={() => navigate('/liked')} className="cursor-pointer rounded-lg p-3 hover:bg-raised">
            <div className="flex aspect-square items-center justify-center rounded-md bg-gradient-to-br from-accent to-[#b8326b] text-white">
              <Heart size={48} fill="currentColor" />
            </div>
            <div className="mt-3 font-semibold">{t.nav.liked}</div>
            <div className="text-[13px] text-muted">{t.common.tracks(liked.length)}</div>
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
              <div className="text-[13px] text-muted">{t.common.tracks(p.tracks.length)}</div>
            </div>
          ))}
          <div className="col-span-full px-3 pt-4 text-sm font-semibold text-muted">{t.smart.section}</div>
          {SMART_IDS.map((id) => (
            <div key={id} data-testid="smart-playlist" onClick={() => navigate(`/smart/${id}`)} className="cursor-pointer rounded-lg p-3 hover:bg-raised">
              <SmartIcon id={id} size={48} tile="aspect-square w-full" />
              <div className="mt-3 truncate font-semibold">{t.smart.names[id]}</div>
              <div className="text-[13px] text-muted">{t.common.tracks(smartCounts[id])}</div>
            </div>
          ))}
          {savedPlaylists.length > 0 && <div className="col-span-full px-3 pt-4 text-sm font-semibold text-muted">{t.library.savedPlaylists}</div>}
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
          <Empty icon={<LibraryIcon size={36} />} title={t.library.noAlbums}>
            {t.library.noAlbumsHint}
          </Empty>
        ))}

      {tab === 'artists' &&
        (artistItems.length ? (
          <div className="-mx-3">
            <CardGrid items={artistItems} />
          </div>
        ) : (
          <Empty icon={<LibraryIcon size={36} />} title={t.library.noArtists}>
            {t.library.noArtistsHint}
          </Empty>
        ))}

      {tab === 'history' &&
        (history.length ? (
          <>
            <div className="mb-2 flex justify-end">
              <button onClick={() => window.confirm(t.library.confirmClearHistory) && clearHistory()} className="text-sm font-semibold text-muted hover:text-fg">
                {t.library.clearHistory}
              </button>
            </div>
            <div className="-mx-2">
              <TrackList tracks={history.map((h) => h.track)} context={{ label: t.context.history }} />
            </div>
          </>
        ) : (
          <Empty icon={<Clock size={36} />} title={t.library.noHistory} />
        ))}
    </div>
  );
}
