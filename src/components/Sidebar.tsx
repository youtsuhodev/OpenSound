import { Download, Heart, Home, Library, ListMusic, Plus, RotateCw, Search, Settings } from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useT } from '../i18n';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { toast } from '../store/ui';
import { installUpdate, openReleasePage, useUpdate } from '../store/update';
import { Cover } from './Cover';


export function Sidebar() {
  const navigate = useNavigate();
  const t = useT();
  const nav = [
    { to: '/', label: t.nav.home, icon: Home, end: true },
    { to: '/search', label: t.nav.search, icon: Search },
    { to: '/library', label: t.nav.library, icon: Library },
  ];
  const playlists = useLibrary((s) => s.playlists);
  const likedCount = useLibrary((s) => s.liked.length);
  const create = useLibrary((s) => s.createPlaylist);
  const playingFrom = usePlayer((s) => s.context?.link);

  const newPlaylist = () => {
    const id = create(t.playlist.defaultName(playlists.length + 1));
    toast(t.playlist.created);
    navigate(`/my/${id}`);
  };

  const item = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-4 rounded-md px-3 py-2 text-[15px] font-semibold transition-colors ${isActive ? 'bg-raised text-fg' : 'text-muted hover:text-fg'}`;

  return (
    <nav aria-label={t.nav.label} className="flex w-60 shrink-0 flex-col gap-2 bg-bg p-2 pr-0">
      <div className="flex items-center gap-2 px-3 py-3">
        <img src="./icon.svg" alt="" className="size-7" />
        <span className="font-display text-lg font-bold tracking-tight">OpenSound</span>
      </div>
      <div className="space-y-0.5">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={item}>
            <Icon size={20} /> {label}
          </NavLink>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between px-3">
        <span className="text-xs font-semibold uppercase text-faint">{t.nav.playlists}</span>
        <button aria-label={t.nav.createPlaylist} title={t.nav.createPlaylist} onClick={newPlaylist} className="rounded-full p-1 text-muted hover:bg-raised hover:text-fg">
          <Plus size={18} />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-1">
        <NavLink to="/liked" className={item}>
          <span className="flex size-8 items-center justify-center rounded bg-gradient-to-br from-accent to-[#b8326b] text-white">
            <Heart size={15} fill="currentColor" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm">{t.nav.liked}</span>
            <span className="block text-xs font-normal text-muted">{t.common.tracks(likedCount)}</span>
          </span>
        </NavLink>
        {playlists.map((p) => (
          <NavLink key={p.id} to={`/my/${p.id}`} className={item} data-testid="sidebar-playlist">
            {p.tracks[0]?.thumbnail ? (
              <Cover src={p.tracks[0].thumbnail} size={32} className="size-8 rounded" />
            ) : (
              <span className="flex size-8 shrink-0 items-center justify-center rounded bg-raised text-muted">
                <ListMusic size={15} />
              </span>
            )}
            <span className="min-w-0">
              <span className={`block truncate text-sm ${playingFrom === `/my/${p.id}` ? 'text-accent' : ''}`}>{p.name}</span>
              <span className="block text-xs font-normal text-muted">{t.common.tracks(p.tracks.length)}</span>
            </span>
          </NavLink>
        ))}
      </div>
      <UpdateButton />
      <NavLink to="/settings" className={item}>
        <Settings size={20} /> {t.nav.settings}
      </NavLink>
    </nav>
  );
}

/** Bouton affiché quand une nouvelle version est prête ou disponible. */
function UpdateButton() {
  const status = useUpdate((s) => s.status);
  const t = useT();
  if (!status?.version || (status.state !== 'ready' && status.state !== 'available')) return null;
  const ready = status.state === 'ready';
  return (
    <button
      data-testid="update-button"
      onClick={() => (ready ? installUpdate() : openReleasePage(status))}
      className="mx-1 flex items-center gap-3 rounded-md bg-accent/15 px-3 py-2 text-left text-sm font-semibold text-accent hover:bg-accent/25"
    >
      {ready ? <RotateCw size={18} /> : <Download size={18} />}
      <span className="min-w-0">{ready ? t.update.restart : t.update.download(status.version)}</span>
    </button>
  );
}
