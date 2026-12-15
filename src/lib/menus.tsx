// Menus contextuels réutilisables pour les titres.
import { Copy, Disc3, Heart, HeartOff, Link2, ListEnd, ListPlus, ListStart, Mic2, Radio, Trash2 } from 'lucide-react';
import type { NavigateFunction } from 'react-router-dom';
import type { Track } from '../../shared/types';
import type { MenuEntry } from '../components/ContextMenu';
import { getT } from '../i18n';
import { bridge } from './api';
import { artistNames } from './format';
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
  const share = getT().share;
  entries.push(
    { separator: true },
    { label: share.copyLink, icon: <Link2 />, onClick: () => copy(trackLink(t), share.linkCopied) },
    { label: share.copyTitle, icon: <Copy />, onClick: () => copy(trackLabel(t), share.titleCopied) },
  );
  const artist = t.artists.find((a) => a.id);
  if (artist || t.album?.id) entries.push({ separator: true });
  if (artist) entries.push({ label: m.goToArtist(artist.name), icon: <Mic2 />, onClick: () => navigate(`/artist/${artist.id}`) });
  if (t.album?.id) entries.push({ label: m.goToAlbum, icon: <Disc3 />, onClick: () => navigate(`/album/${t.album!.id}`) });
  if (extra.length) entries.push({ separator: true }, ...extra);
  return entries;
}

/** Lien YouTube Music d'un titre. */
export const trackLink = (t: Track) => `https://music.youtube.com/watch?v=${encodeURIComponent(t.videoId)}`;
/** « Titre – Artiste » */
export const trackLabel = (t: Track) => (t.artists.length ? `${t.title} – ${artistNames(t.artists)}` : t.title);

async function copy(text: string, done: string) {
  try {
    await bridge().app.copy(text);
    toast(done);
  } catch (e) {
    toast((e as Error).message, 'error');
  }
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
