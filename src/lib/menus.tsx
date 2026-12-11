// Menus contextuels réutilisables pour les titres.
import { Disc3, Heart, HeartOff, ListEnd, ListPlus, ListStart, Mic2, Radio, Trash2 } from 'lucide-react';
import type { NavigateFunction } from 'react-router-dom';
import type { Track } from '../../shared/types';
import type { MenuEntry } from '../components/ContextMenu';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { toast, useUi } from '../store/ui';

export function trackMenu(t: Track, navigate: NavigateFunction, extra: MenuEntry[] = []): MenuEntry[] {
  const lib = useLibrary.getState();
  const player = usePlayer.getState();
  const liked = lib.isLiked(t.videoId);
  const entries: MenuEntry[] = [
    { label: 'Lire ensuite', icon: <ListStart />, onClick: () => player.playNext([t]) },
    { label: 'Ajouter à la file', icon: <ListEnd />, onClick: () => player.addToQueue([t]) },
    { label: 'Lancer la radio du titre', icon: <Radio />, onClick: () => player.playRadio(t) },
    { separator: true },
    {
      label: liked ? 'Retirer des titres likés' : 'Ajouter aux titres likés',
      icon: liked ? <HeartOff /> : <Heart />,
      onClick: () => toast(useLibrary.getState().toggleLike(t) ? 'Ajouté aux titres likés' : 'Retiré des titres likés'),
    },
    { label: 'Ajouter à une playlist…', icon: <ListPlus />, onClick: () => useUi.getState().openAddToPlaylist([t]) },
  ];
  const artist = t.artists.find((a) => a.id);
  if (artist || t.album?.id) entries.push({ separator: true });
  if (artist) entries.push({ label: `Voir l'artiste (${artist.name})`, icon: <Mic2 />, onClick: () => navigate(`/artist/${artist.id}`) });
  if (t.album?.id) entries.push({ label: "Voir l'album", icon: <Disc3 />, onClick: () => navigate(`/album/${t.album!.id}`) });
  if (extra.length) entries.push({ separator: true }, ...extra);
  return entries;
}

export const removeEntry = (label: string, onClick: () => void): MenuEntry => ({ label, icon: <Trash2 />, onClick, danger: true });

/** Ouvre un menu à la position d'un clic ou d'un bouton. */
export function openMenuAt(e: React.MouseEvent, entries: MenuEntry[]) {
  e.preventDefault();
  e.stopPropagation();
  const target = e.currentTarget as HTMLElement;
  if (e.type === 'contextmenu') useUi.getState().openMenu(e.clientX, e.clientY, entries);
  else {
    const r = target.getBoundingClientRect();
    useUi.getState().openMenu(r.left, r.bottom + 4, entries);
  }
}
