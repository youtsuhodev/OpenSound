import { Bookmark, ListEnd, ListPlus } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { CollectionHeader, IconAction, PlayButton, ShuffleAction } from '../components/Header';
import { ErrorState, RowsSkeleton } from '../components/States';
import { TrackList } from '../components/TrackList';
import { ytm } from '../lib/api';
import { formatTotal } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { toast, useUi } from '../store/ui';

export default function PlaylistPage() {
  const { id = '' } = useParams();
  const { data: p, error, loading, retry } = useAsync(() => ytm.playlist(id), [id]);
  const saved = useLibrary((s) => s.saved.some((c) => c.id === id));
  const toggleSaved = useLibrary((s) => s.toggleSaved);
  const player = usePlayer.getState();
  const link = `/playlist/${id}`;

  if (loading) return <RowsSkeleton rows={10} />;
  if (error || !p) return <ErrorState message={`Playlist introuvable : ${error}`} onRetry={retry} />;
  const ctx = { label: `Playlist · ${p.title}`, link };

  return (
    <div className="pb-10">
      <CollectionHeader
        cover={p.thumbnail}
        eyebrow="Playlist"
        title={p.title}
        description={p.description}
        meta={
          <>
            {p.author && <span className="font-semibold text-fg">{p.author} • </span>}
            {formatTotal(p.tracks)}
          </>
        }
      />
      <div className="flex items-center gap-3 px-6 pb-4">
        <PlayButton tracks={p.tracks} link={link} onPlay={() => player.playTracks(p.tracks, 0, { context: ctx })} />
        <ShuffleAction onClick={() => player.playTracks(p.tracks, 0, { context: ctx, shuffle: true })} />
        <IconAction
          testId="save-collection"
          label={saved ? 'Retirer de la bibliothèque' : 'Enregistrer dans la bibliothèque'}
          active={saved}
          onClick={() =>
            toast(
              toggleSaved({ kind: 'playlist', id, title: p.title, subtitle: p.author, thumbnail: p.thumbnail })
                ? 'Playlist enregistrée dans la bibliothèque'
                : 'Playlist retirée de la bibliothèque',
            )
          }
        >
          <Bookmark size={24} fill={saved ? 'currentColor' : 'none'} />
        </IconAction>
        <IconAction label="Ajouter tout à la file" onClick={() => player.addToQueue(p.tracks)}>
          <ListEnd size={24} />
        </IconAction>
        <IconAction label="Copier dans une de mes playlists" onClick={() => useUi.getState().openAddToPlaylist(p.tracks)}>
          <ListPlus size={24} />
        </IconAction>
      </div>
      <div className="px-4">
        {p.tracks.length ? <TrackList tracks={p.tracks} context={ctx} /> : <p className="px-2 text-sm text-muted">Cette playlist est vide.</p>}
      </div>
    </div>
  );
}
