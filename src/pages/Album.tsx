import { Bookmark, ListEnd, ListPlus, MoreHorizontal } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { CollectionHeader, IconAction, PlayButton, ShuffleAction } from '../components/Header';
import { ShelfRow } from '../components/MediaCard';
import { ErrorState, RowsSkeleton } from '../components/States';
import { TrackList } from '../components/TrackList';
import { useT } from '../i18n';
import { ytm } from '../lib/api';
import { formatTotal } from '../lib/format';
import { openMenuAt } from '../lib/menus';
import { useAsync } from '../lib/useAsync';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { toast, useUi } from '../store/ui';

export default function AlbumPage() {
  const { id = '' } = useParams();
  const { data: a, error, loading, retry } = useAsync(() => ytm.album(id), [id]);
  const saved = useLibrary((s) => s.saved.some((c) => c.id === id));
  const toggleSaved = useLibrary((s) => s.toggleSaved);
  const player = usePlayer.getState();
  const link = `/album/${id}`;
  const t = useT();

  if (loading) return <RowsSkeleton rows={10} />;
  if (error || !a) return <ErrorState message={t.collection.albumNotFound(error || '')} onRetry={retry} />;
  const ctx = { label: t.context.album(a.title), link };

  return (
    <div className="pb-10">
      <CollectionHeader
        cover={a.thumbnail}
        eyebrow={a.kindLabel || t.kinds.album}
        title={a.title}
        meta={
          <>
            {a.artists.map((ar, i) => (
              <span key={i}>
                {i > 0 && ', '}
                {ar.id ? (
                  <Link to={`/artist/${ar.id}`} className="font-semibold text-fg hover:underline">
                    {ar.name}
                  </Link>
                ) : (
                  <span className="font-semibold text-fg">{ar.name}</span>
                )}
              </span>
            ))}
            {a.year && ` • ${a.year}`} • {formatTotal(a.tracks)}
          </>
        }
      />
      <div className="flex items-center gap-3 px-6 pb-4">
        <PlayButton tracks={a.tracks} link={link} onPlay={() => player.playTracks(a.tracks, 0, { context: ctx })} />
        <ShuffleAction onClick={() => player.playTracks(a.tracks, 0, { context: ctx, shuffle: true })} />
        <IconAction
          testId="save-collection"
          label={saved ? t.collection.unsave : t.collection.save}
          active={saved}
          onClick={() =>
            toast(
              toggleSaved({ kind: 'album', id, title: a.title, subtitle: a.artists.map((x) => x.name).join(', '), thumbnail: a.thumbnail })
                ? t.collection.albumSaved
                : t.collection.albumRemoved,
            )
          }
        >
          <Bookmark size={24} fill={saved ? 'currentColor' : 'none'} />
        </IconAction>
        <IconAction
          label={t.common.moreOptions}
          onClick={(e) =>
            openMenuAt(e, [
              { label: t.menu.addAllToQueue, icon: <ListEnd />, onClick: () => player.addToQueue(a.tracks) },
              { label: t.menu.addAllToPlaylist, icon: <ListPlus />, onClick: () => useUi.getState().openAddToPlaylist(a.tracks) },
            ])
          }
        >
          <MoreHorizontal size={24} />
        </IconAction>
      </div>
      <div className="px-4">
        <TrackList tracks={a.tracks} context={ctx} showCover={false} showAlbum={false} numbered />
      </div>
      {a.description && <p className="mt-6 max-w-3xl whitespace-pre-line px-6 text-sm text-muted">{a.description}</p>}
      <div className="mt-8 px-3">
        {a.related.map((s, i) => (
          <ShelfRow key={i} shelf={s} />
        ))}
      </div>
    </div>
  );
}
