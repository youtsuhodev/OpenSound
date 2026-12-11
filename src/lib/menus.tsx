// Menus contextuels réutilisables pour les titres.
import { Disc3, Heart, HeartOff, ListEnd, ListPlus, ListStart, Mic2, Radio, Trash2 } from 'lucide-react';
import type { NavigateFunction } from 'react-router-dom';
import type { Track } from '../../shared/types';
import type { MenuEntry } from '../components/ContextMenu';
import { getT } from '../i18n';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { toast, useUi } from '../store/ui';

export function trackMenu(t: Track, navigate: NavigateFunction, extra: MenuEntry[] = []): MenuEntry[] {
  const lib = useLibrary.getState();
  const player = usePlayer.getState();
  const liked = lib.isLiked(t.videoId);
  const m = getT().menu;
  const likes = getT().likes;
  const entries: MenuEntry[] = [
    { label: m.playNext, icon: <ListStart />, onClick: () => player.playNext([t]) },
    { label: m.addToQueue, icon: <ListEnd />, onClick: () => player.addToQueue([t]) },
    { label: m.startRadio, icon: <Radio />, onClick: () => player.playRadio(t) },
    { separator: true },
    {
      label: liked ? likes.remove : likes.add,
      icon: liked ? <HeartOff /> : <Heart />,
      onClick: () => toast(useLibrary.getState().toggleLike(t) ? likes.added : likes.removed),
    },
    { label: m.addToPlaylist, icon: <ListPlus />, onClick: () => useUi.getState().openAddToPlaylist([t]) },
  ];
  const artist = t.artists.find((a) => a.id);
  if (artist || t.album?.id) entries.push({ separator: true });
  if (artist) entries.push({ label: m.goToArtist(artist.name), icon: <Mic2 />, onClick: () => navigate(`/artist/${artist.id}`) });
  if (t.album?.id) entries.push({ label: m.goToAlbum, icon: <Disc3 />, onClick: () => navigate(`/album/${t.album!.id}`) });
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
