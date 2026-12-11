import { Heart, Home, Library, ListMusic, Plus, Search, Settings } from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { toast } from '../store/ui';
import { Cover } from './Cover';

const nav = [
  { to: '/', label: 'Accueil', icon: Home, end: true },
  { to: '/search', label: 'Rechercher', icon: Search },
  { to: '/library', label: 'Bibliothèque', icon: Library },
];

export function Sidebar() {
  const navigate = useNavigate();
  const playlists = useLibrary((s) => s.playlists);
  const likedCount = useLibrary((s) => s.liked.length);
  const create = useLibrary((s) => s.createPlaylist);
  const playingFrom = usePlayer((s) => s.context?.link);

  const newPlaylist = () => {
    const id = create(`Ma playlist n° ${playlists.length + 1}`);
    toast('Playlist créée');
    navigate(`/my/${id}`);
  };

  const item = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-4 rounded-md px-3 py-2 text-[15px] font-semibold transition-colors ${isActive ? 'bg-raised text-fg' : 'text-muted hover:text-fg'}`;

  return (
    <nav aria-label="Navigation principale" className="flex w-60 shrink-0 flex-col gap-2 bg-bg p-2 pr-0">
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
        <span className="text-xs font-semibold uppercase text-faint">Playlists</span>
        <button aria-label="Créer une playlist" title="Créer une playlist" onClick={newPlaylist} className="rounded-full p-1 text-muted hover:bg-raised hover:text-fg">
          <Plus size={18} />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-1">
        <NavLink to="/liked" className={item}>
          <span className="flex size-8 items-center justify-center rounded bg-gradient-to-br from-accent to-[#b8326b] text-white">
            <Heart size={15} fill="currentColor" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm">Titres likés</span>
            <span className="block text-xs font-normal text-muted">{likedCount} titre{likedCount > 1 ? 's' : ''}</span>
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
              <span className="block text-xs font-normal text-muted">{p.tracks.length} titre{p.tracks.length > 1 ? 's' : ''}</span>
            </span>
          </NavLink>
        ))}
      </div>
      <NavLink to="/settings" className={item}>
        <Settings size={20} /> Réglages
      </NavLink>
    </nav>
  );
}
