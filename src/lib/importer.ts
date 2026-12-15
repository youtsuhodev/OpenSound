// Import de playlists : chaque titre est cherché dans le catalogue YouTube Music.

import type { ImportEntry, Track } from '../../shared/types';
import { ytm } from './api';

/** recherches lancées en même temps */
const PARALLEL = 3;
/** écart de durée toléré pour préférer un résultat à un autre, en secondes */
const DURATION_SLACK = 10;

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1 || /\d/.test(w));

/**
 * Le résultat ressemble-t-il à la ligne importée ? Au moins la moitié des mots
 * du titre doivent s'y retrouver (titre, artistes ou album du résultat), et
 * l'artiste doit correspondre sauf si presque tout le titre correspond.
 * Sans mot exploitable (titre fait de symboles), on fait confiance à la recherche.
 */
export function resembles(entry: ImportEntry, t: Track): boolean {
  const want = words(entry.title);
  if (!want.length) return true;
  const artistWords = new Set(words(t.artists.map((a) => a.name).join(' ')));
  const hay = new Set([...words(t.title), ...artistWords, ...words(t.album?.name || '')]);
  const titleHit = want.filter((w) => hay.has(w)).length / want.length;
  const wantArtist = words(entry.artist);
  const artistHit = !wantArtist.length || wantArtist.some((w) => artistWords.has(w) || hay.has(w));
  return titleHit >= 0.5 && (artistHit || titleHit >= 0.8);
}

/**
 * Meilleur résultat pour une ligne importée : parmi les premiers résultats qui
 * lui ressemblent, celui dont la durée est la plus proche (si on la connaît),
 * sinon le premier. Aucun ne ressemble : introuvable.
 */
export function pickMatch(entry: ImportEntry, candidates: Track[]): Track | null {
  const pool = candidates.slice(0, 5).filter((t) => resembles(entry, t));
  if (!pool.length) return null;
  if (!entry.duration) return pool[0];
  const close = pool.find((t) => t.duration && Math.abs(t.duration - entry.duration!) <= DURATION_SLACK);
  return close || pool[0];
}

async function findOne(entry: ImportEntry): Promise<Track | null> {
  const q = `${entry.title} ${entry.artist}`.trim();
  const songs = await ytm.search(q, 'songs');
  const hit = pickMatch(entry, songs.songs.map((i) => i.track!).filter(Boolean));
  if (hit) return hit;
  // Pas de « titre » au catalogue (remix, live…) : une vidéo fera l'affaire.
  const videos = await ytm.search(q, 'videos');
  return pickMatch(entry, videos.videos.map((i) => i.track!).filter(Boolean));
}

export interface MatchResult {
  /** titres trouvés, dans l'ordre de la source, sans doublon */
  tracks: Track[];
  /** lignes sans résultat */
  missing: ImportEntry[];
}

export async function matchEntries(entries: ImportEntry[], onProgress: (done: number) => void, signal?: AbortSignal): Promise<MatchResult> {
  const found: (Track | null)[] = new Array(entries.length).fill(null);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < entries.length && !signal?.aborted) {
      const i = next++;
      try {
        found[i] = await findOne(entries[i]);
      } catch {
        // une recherche ratée (réseau) compte comme « introuvable »
      }
      onProgress(++done);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  const seen = new Set<string>();
  const tracks: Track[] = [];
  const missing: ImportEntry[] = [];
  found.forEach((t, i) => {
    if (!t) missing.push(entries[i]);
    else if (!seen.has(t.videoId)) {
      seen.add(t.videoId);
      tracks.push(t);
    }
  });
  return { tracks, missing };
}
