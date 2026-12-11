import { ArrowDown, ArrowUp, ListMusic, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Cover } from '../components/Cover';
import { CollectionHeader, IconAction, PlayButton, ShuffleAction } from '../components/Header';
import { Empty } from '../components/States';
import { TrackList } from '../components/TrackList';
import { useT } from '../i18n';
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
  const t = useT();

  if (!p)
    return (
      <Empty icon={<ListMusic size={36} />} title={t.myPlaylist.notFound}>
        {t.myPlaylist.notFoundHint} <Link to="/library" className="underline">{t.myPlaylist.backToLibrary}</Link>
      </Empty>
    );
  const link = `/my/${id}`;
  const ctx = { label: t.context.playlist(p.name), link };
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
            toast(t.playlist.edited);
          }}
        >
          <Mosaic thumbs={thumbs} />
          <div className="flex flex-1 flex-col gap-2">
            <input autoFocus aria-label={t.myPlaylist.nameLabel} value={name} onChange={(e) => setName(e.target.value)} className="rounded-md border border-line bg-raised px-3 py-2 font-display text-3xl font-bold outline-none focus:border-accent" />
            <textarea aria-label={t.common.description} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t.myPlaylist.descPlaceholder} rows={2} className="rounded-md border border-line bg-raised px-3 py-2 text-sm outline-none focus:border-accent" />
            <div className="flex gap-2">
              <button type="submit" className="rounded-full bg-fg px-5 py-1.5 text-sm font-semibold text-bg">{t.common.save}</button>
              <button type="button" onClick={() => setEditing(false)} className="rounded-full px-4 py-1.5 text-sm font-semibold text-muted hover:text-fg">{t.common.cancel}</button>
            </div>
          </div>
        </form>
      ) : (
        <CollectionHeader coverNode={<Mosaic thumbs={thumbs} />} eyebrow={t.myPlaylist.eyebrow} title={p.name} description={p.description} meta={formatTotal(p.tracks)} />
      )}
      <div className="flex items-center gap-3 px-6 pb-4">
        <PlayButton tracks={p.tracks} link={link} onPlay={() => player.playTracks(p.tracks, 0, { context: ctx })} />
        <ShuffleAction onClick={() => player.playTracks(p.tracks, 0, { context: ctx, shuffle: true })} />
        <IconAction
          testId="edit-playlist"
          label={t.myPlaylist.edit}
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
          label={t.myPlaylist.delete}
          onClick={() => {
            if (window.confirm(t.myPlaylist.confirmDelete(p.name))) {
              lib.deletePlaylist(id);
              toast(t.playlist.deleted);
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
              ...(i > 0 ? [{ label: t.menu.moveUp, icon: <ArrowUp />, onClick: () => lib.movePlaylistTrack(id, i, i - 1) }] : []),
              ...(i < p.tracks.length - 1 ? [{ label: t.menu.moveDown, icon: <ArrowDown />, onClick: () => lib.movePlaylistTrack(id, i, i + 1) }] : []),
              removeEntry(t.menu.removeFromPlaylist, () => {
                lib.removeFromPlaylist(id, i);
                toast(t.playlist.trackRemoved);
              }),
            ]}
          />
        ) : (
          <Empty icon={<ListMusic size={36} />} title={t.myPlaylist.emptyTitle}>
            {t.myPlaylist.emptyHint}
          </Empty>
        )}
      </div>
    </div>
  );
}
