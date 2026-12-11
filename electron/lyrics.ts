// Paroles via LRCLIB (base libre, avec paroles synchronisées). https://lrclib.net

import type { LyricLine, Lyrics } from '../shared/types';

const API = 'https://lrclib.net/api';
const HEADERS = { 'User-Agent': 'OpenSound/2.0 (lecteur personnel)' };

/** Convertit un texte LRC « [mm:ss.xx] paroles » en lignes horodatées. */
export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
    if (!stamps.length) continue;
    const text = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const s of stamps) {
      const time = Number(s[1]) * 60 + Number(s[2].replace(':', '.'));
      lines.push({ time, text });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

/** Nettoie un titre YouTube : « (Official Video) », « [Clip officiel] », « feat. »… */
export function cleanTitle(title: string): string {
  return title
    .replace(/\s*[([](?:official|offici|clip|lyrics?|paroles|audio|video|vidéo|visuali[sz]er|hd|4k|remaster(?:ed)?[^)\]]*|explicit)[^)\]]*[)\]]/gi, '')
    .replace(/\s*[([]\s*(?:feat|ft)\.?[^)\]]*[)\]]/gi, '')
    .replace(/\s+(?:feat|ft)\.?\s.*$/i, '')
    .trim();
}

interface LrclibRecord {
  trackName: string;
  artistName: string;
  duration: number;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
}

function toLyrics(r: LrclibRecord): Lyrics {
  return {
    source: 'LRCLIB',
    synced: r.syncedLyrics ? parseLrc(r.syncedLyrics) : null,
    plain: r.plainLyrics,
    instrumental: r.instrumental,
  };
}

const cache = new Map<string, Lyrics | null>();

export async function getLyrics(title: string, artist: string, duration?: number, album?: string): Promise<Lyrics | null> {
  const t = cleanTitle(title);
  // Le nom d'artiste YouTube peut contenir « - Topic » ou « VEVO »
  const a = artist.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim();
  const key = `${t}|${a}|${Math.round(duration || 0)}`;
  if (cache.has(key)) return cache.get(key)!;

  let result: Lyrics | null = null;
  try {
    const q = new URLSearchParams({ track_name: t, artist_name: a });
    if (album) q.set('album_name', album);
    if (duration) q.set('duration', String(Math.round(duration)));
    const exact = await fetch(`${API}/get?${q}`, { headers: HEADERS });
    if (exact.ok) result = toLyrics((await exact.json()) as LrclibRecord);

    if (!result || (!result.synced && !result.plain && !result.instrumental)) {
      const s = await fetch(`${API}/search?${new URLSearchParams({ track_name: t, artist_name: a })}`, { headers: HEADERS });
      if (s.ok) {
        const list = (await s.json()) as LrclibRecord[];
        // On préfère des paroles synchronisées de durée proche
        const scored = list
          .filter((r) => r.syncedLyrics || r.plainLyrics || r.instrumental)
          .map((r) => ({ r, score: (r.syncedLyrics ? 0 : 30) + (duration ? Math.abs(r.duration - duration) : 0) }))
          .sort((x, y) => x.score - y.score);
        if (scored[0] && (!duration || Math.abs(scored[0].r.duration - duration) < 15)) result = toLyrics(scored[0].r);
      }
    }
  } catch {
    return null; // hors ligne : pas de cache, on réessaiera
  }
  cache.set(key, result);
  return result;
}
