import { ArrowDown, ArrowUp, ListMusic, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Cover } from '../components/Cover';
import { CollectionHeader, IconAction, PlayButton, ShuffleAction } from '../components/Header';
import { Empty } from '../components/States';
import { TrackList } from '../components/TrackList';
import { formatTotal } from '../lib/format';
import { removeEntry } from '../lib/menus';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { toast } from '../store/ui';

function Mosaic({ thumbs }: { thumbs: (string | undefined)[] }) {
  if (thumbs.length < 4) return <Cover src={thumbs[0]} size={220} className="size-52 shadow-2xl shadow-black/60" />;
  return (
    <div className="grid size-52 shrink-0 grid-cols-2 overflow-hidden rounded-md shadow-2xl shadow-black/60">
      {thumbs.slice(0, 4).map((t, i) => (
        <Cover key={i} src={t} size={110} className="size-full rounded-none" />
      ))}
    </div>
  );
}

export default function MyPlaylistPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const p = useLibrary((s) => s.playlists.find((x) => x.id === id));
  const lib = useLibrary.getState();
  const player = usePlayer.getState();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');

  if (!p)
    return (
      <Empty icon={<ListMusic size={36} />} title="Playlist introuvable">
        Elle a peut-être été supprimée. <Link to="/library" className="underline">Retour à la bibliothèque</Link>
      </Empty>
    );
  const link = `/my/${id}`;
  const ctx = { label: `Playlist · ${p.name}`, link };
  const thumbs = [...new Set(p.tracks.map((t) => t.thumbnail).filter(Boolean))];

  return (
    <div className="pb-10">
      {editing ? (
        <form
          className="flex items-end gap-6 px-6 pb-6 pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            lib.renamePlaylist(id, name, desc);
            setEditing(false);
            toast('Playlist modifiée');
          }}
        >
          <Mosaic thumbs={thumbs} />
          <div className="flex flex-1 flex-col gap-2">
            <input autoFocus aria-label="Nom de la playlist" value={name} onChange={(e) => setName(e.target.value)} className="rounded-md border border-line bg-raised px-3 py-2 font-display text-3xl font-bold outline-none focus:border-accent" />
            <textarea aria-label="Description" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description (facultatif)" rows={2} className="rounded-md border border-line bg-raised px-3 py-2 text-sm outline-none focus:border-accent" />
            <div className="flex gap-2">
              <button type="submit" className="rounded-full bg-fg px-5 py-1.5 text-sm font-semibold text-bg">Enregistrer</button>
              <button type="button" onClick={() => setEditing(false)} className="rounded-full px-4 py-1.5 text-sm font-semibold text-muted hover:text-fg">Annuler</button>
            </div>
          </div>
        </form>
      ) : (
        <CollectionHeader coverNode={<Mosaic thumbs={thumbs} />} eyebrow="Ma playlist" title={p.name} description={p.description} meta={formatTotal(p.tracks)} />
      )}
      <div className="flex items-center gap-3 px-6 pb-4">
        <PlayButton tracks={p.tracks} link={link} onPlay={() => player.playTracks(p.tracks, 0, { context: ctx })} />
        <ShuffleAction onClick={() => player.playTracks(p.tracks, 0, { context: ctx, shuffle: true })} />
        <IconAction
          testId="edit-playlist"
          label="Modifier le nom et la description"
          onClick={() => {
            setName(p.name);
            setDesc(p.description || '');
            setEditing(true);
          }}
        >
          <Pencil size={22} />
        </IconAction>
        <IconAction
          testId="delete-playlist"
          label="Supprimer la playlist"
          onClick={() => {
            if (window.confirm(`Supprimer « ${p.name} » ? Cette action est définitive.`)) {
              lib.deletePlaylist(id);
              toast('Playlist supprimée');
              navigate('/library');
            }
          }}
        >
          <Trash2 size={22} />
        </IconAction>
      </div>
      <div className="px-4">
        {p.tracks.length ? (
          <TrackList
            tracks={p.tracks}
            context={ctx}
            extraMenu={(_t, i) => [
              ...(i > 0 ? [{ label: 'Monter', icon: <ArrowUp />, onClick: () => lib.movePlaylistTrack(id, i, i - 1) }] : []),
              ...(i < p.tracks.length - 1 ? [{ label: 'Descendre', icon: <ArrowDown />, onClick: () => lib.movePlaylistTrack(id, i, i + 1) }] : []),
              removeEntry('Retirer de cette playlist', () => {
                lib.removeFromPlaylist(id, i);
                toast('Titre retiré de la playlist');
              }),
            ]}
          />
        ) : (
          <Empty icon={<ListMusic size={36} />} title="Cette playlist est vide">
            Faites un clic droit sur un titre (ou « … ») puis « Ajouter à une playlist ».
          </Empty>
        )}
      </div>
    </div>
  );
}
