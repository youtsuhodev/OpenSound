// Playlists intelligentes : calculées à partir de la bibliothèque, toujours à jour.
// Logique pure (testée dans tests/unit/smart.test.ts).

import type { LibraryTrack, PlayStat, Track, UserPlaylist } from '../../shared/types';

export type SmartId = 'most-played' | 'recent' | 'forgotten';
export const SMART_IDS: SmartId[] = ['most-played', 'recent', 'forgotten'];
export const isSmartId = (id: string): id is SmartId => (SMART_IDS as string[]).includes(id);

const DAY = 24 * 60 * 60 * 1000;
/** « pas écoutés depuis » : 30 jours */
export const FORGOTTEN_AFTER = 30 * DAY;
export const MOST_PLAYED_LIMIT = 50;
export const RECENT_LIMIT = 50;
export const FORGOTTEN_LIMIT = 200;

export interface SmartSource {
  liked: LibraryTrack[];
  playlists: UserPlaylist[];
  stats: Record<string, PlayStat>;
}

/** Titres les plus écoutés ; à égalité, le plus récemment écouté d'abord. */
export function mostPlayed(stats: Record<string, PlayStat>, limit = MOST_PLAYED_LIMIT): Track[] {
  return Object.values(stats)
    .sort((a, b) => b.count - a.count || b.lastPlayedAt - a.lastPlayedAt)
    .slice(0, limit)
    .map((s) => s.track);
}

/**
 * Titres de la bibliothèque (likés puis playlists), sans doublon, avec la date
 * d'ajout la plus récente de chacun. Les titres sans date (ajoutés avant que
 * l'app l'enregistre) gardent l'ordre de la bibliothèque, après les autres.
 */
function libraryTracks(src: SmartSource): { track: LibraryTrack; addedAt: number; order: number }[] {
  const byId = new Map<string, { track: LibraryTrack; addedAt: number; order: number }>();
  let order = 0;
  for (const t of [...src.liked, ...src.playlists.flatMap((p) => p.tracks)]) {
    const addedAt = t.addedAt || 0;
    const have = byId.get(t.videoId);
    if (!have) byId.set(t.videoId, { track: t, addedAt, order: order++ });
    else if (addedAt > have.addedAt) have.addedAt = addedAt;
  }
  return [...byId.values()];
}

/** Derniers titres ajoutés aux titres likés ou à une playlist. */
export function recentlyAdded(src: SmartSource, limit = RECENT_LIMIT): Track[] {
  return libraryTracks(src)
    .sort((a, b) => b.addedAt - a.addedAt || a.order - b.order)
    .slice(0, limit)
    .map((x) => x.track);
}

/**
 * Titres de la bibliothèque pas écoutés depuis 30 jours, le plus oublié d'abord.
 * Un titre jamais écouté compte depuis son ajout : un titre ajouté hier n'y est pas.
 */
export function forgotten(src: SmartSource, now = Date.now(), limit = FORGOTTEN_LIMIT): Track[] {
  return libraryTracks(src)
    .map((x) => ({ ...x, last: src.stats[x.track.videoId]?.lastPlayedAt || x.addedAt }))
    .filter((x) => now - x.last >= FORGOTTEN_AFTER)
    .sort((a, b) => a.last - b.last || a.order - b.order)
    .slice(0, limit)
    .map((x) => x.track);
}

export function smartTracks(id: SmartId, src: SmartSource, now = Date.now()): Track[] {
  if (id === 'most-played') return mostPlayed(src.stats);
  if (id === 'recent') return recentlyAdded(src);
  return forgotten(src, now);
}
