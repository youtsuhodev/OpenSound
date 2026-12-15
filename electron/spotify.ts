// Lecture d'une playlist ou d'un album Spotify public, sans compte ni clé d'API :
// on lit la page du lecteur intégrable (open.spotify.com/embed/…), qui contient
// le nom et la liste des titres. Spotify n'y met que les 100 premiers titres.

import type { ImportSource } from '../shared/types';

/** Codes d'erreur, traduits par l'interface (src/i18n, import.errors). */
export const SPOTIFY_ERRORS = { invalid: 'spotify:invalid', notFound: 'spotify:not-found', unreadable: 'spotify:unreadable' } as const;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
/** nombre maximal de titres renvoyés par la page intégrable */
export const SPOTIFY_EMBED_LIMIT = 100;

/** Extrait la playlist du JSON __NEXT_DATA__ de la page intégrable. */
export function parseSpotifyEmbed(html: string): ImportSource {
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) throw new Error(SPOTIFY_ERRORS.unreadable);
  const entity = JSON.parse(m[1])?.props?.pageProps?.state?.data?.entity;
  if (!entity || !Array.isArray(entity.trackList)) throw new Error(SPOTIFY_ERRORS.unreadable);
  const entries = (entity.trackList as any[])
    .filter((t) => t && typeof t.title === 'string')
    .map((t) => ({
      title: t.title as string,
      // « subtitle » liste les artistes séparés par des virgules ; le premier suffit pour chercher
      artist: String(t.subtitle || '').split(/\s*,\s*/)[0],
      album: entity.type === 'album' ? String(entity.name || '') || undefined : undefined,
      duration: typeof t.duration === 'number' ? Math.round(t.duration / 1000) : undefined,
    }));
  return { name: String(entity.name || entity.title || 'Spotify'), entries, truncated: entries.length >= SPOTIFY_EMBED_LIMIT };
}

export async function fetchSpotify(type: 'playlist' | 'album', id: string): Promise<ImportSource> {
  if (!/^[A-Za-z0-9]{10,40}$/.test(id) || (type !== 'playlist' && type !== 'album')) throw new Error(SPOTIFY_ERRORS.invalid);
  const res = await fetch(`https://open.spotify.com/embed/${type}/${id}`, { headers: { 'User-Agent': UA, 'Accept-Language': 'en' } });
  if (res.status === 404) throw new Error(SPOTIFY_ERRORS.notFound);
  if (!res.ok) throw new Error(`Spotify: HTTP ${res.status}`);
  return parseSpotifyEmbed(await res.text());
}
