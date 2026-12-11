// Lancer la lecture d'un élément quelconque (carte, résultat de recherche…).
import type { MediaItem } from '../../shared/types';
import { usePlayer } from '../store/player';
import { toast } from '../store/ui';
import { ytm } from './api';

export function itemRoute(item: MediaItem): string | null {
  switch (item.kind) {
    case 'album':
    case 'single':
      return `/album/${item.id}`;
    case 'artist':
      return `/artist/${item.id}`;
    case 'playlist':
      return `/playlist/${item.id}`;
    default:
      return null;
  }
}

export async function playItem(item: MediaItem, shuffle = false) {
  const player = usePlayer.getState();
  try {
    if (item.track) return player.playRadio(item.track);
    if (item.kind === 'album' || item.kind === 'single') {
      const a = await ytm.album(item.id);
      return player.playTracks(a.tracks, 0, { shuffle, context: { label: `Album · ${a.title}`, link: `/album/${item.id}` } });
    }
    if (item.kind === 'playlist') {
      const p = await ytm.playlist(item.id);
      return player.playTracks(p.tracks, 0, { shuffle, context: { label: `Playlist · ${p.title}`, link: `/playlist/${item.id}` } });
    }
    if (item.kind === 'artist') {
      const a = await ytm.artist(item.id);
      const ctx = { label: `Radio · ${a.name}`, link: `/artist/${item.id}` };
      if (a.radioPlaylistId) return player.playPlaylistId(a.radioPlaylistId, ctx, false, a.radioVideoId);
      return player.playTracks(a.topSongs, 0, { context: ctx });
    }
  } catch (e) {
    toast(`Lecture impossible : ${(e as Error).message}`, 'error');
  }
}
