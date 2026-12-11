import { ListMusic, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useT } from '../i18n';
import { useLibrary } from '../store/library';
import { toast, useUi } from '../store/ui';

/** Fenêtre « Ajouter à une playlist ». */
export function AddToPlaylistDialog() {
  const tracks = useUi((s) => s.addToPlaylist);
  const close = useUi((s) => s.closeAddToPlaylist);
  const playlists = useLibrary((s) => s.playlists);
  const add = useLibrary((s) => s.addToPlaylist);
  const create = useLibrary((s) => s.createPlaylist);
  const [name, setName] = useState('');
  const t = useT();

  useEffect(() => {
    setName('');
    if (!tracks) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tracks, close]);

  if (!tracks) return null;
  const label = tracks.length === 1 ? t.addDialog.quoted(tracks[0].title) : t.common.tracks(tracks.length);

  const pick = (id: string, pname: string) => {
    const n = add(id, tracks);
    toast(n ? t.playlist.addedTo(pname) : t.playlist.alreadyIn(pname));
    close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onMouseDown={close}>
      <div role="dialog" aria-modal="true" aria-label={t.addDialog.title} onMouseDown={(e) => e.stopPropagation()} className="w-[420px] rounded-xl border border-line bg-raised p-5 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold">{t.addDialog.title}</h2>
            <p className="truncate text-sm text-muted">{label}</p>
          </div>
          <button aria-label={t.common.close} onClick={close} className="rounded-full p-1 text-muted hover:text-fg">
            <X size={18} />
          </button>
        </div>
        <form
          className="mb-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = name.trim() || t.playlist.defaultName(playlists.length + 1);
            create(n, tracks);
            toast(t.playlist.createdNamed(n));
            close();
          }}
        >
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.addDialog.newNamePlaceholder}
            aria-label={t.addDialog.newNameLabel}
            className="flex-1 rounded-md border border-line bg-panel px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-2 text-sm font-semibold text-black hover:bg-accent-strong">
            <Plus size={16} /> {t.common.create}
          </button>
        </form>
        <div className="max-h-72 overflow-y-auto">
          {playlists.length === 0 && <p className="py-4 text-center text-sm text-muted">{t.addDialog.none}</p>}
          {playlists.map((p) => (
            <button key={p.id} onClick={() => pick(p.id, p.name)} className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-hover">
              <span className="flex size-9 items-center justify-center rounded bg-panel text-muted">
                <ListMusic size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{p.name}</span>
                <span className="block text-xs text-muted">{t.common.tracks(p.tracks.length)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
