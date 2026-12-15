// Nouvelles sorties des artistes suivis : vérifiées au démarrage, puis toutes les 12 h.
// La comparaison (diffReleases) est pure et testée dans tests/unit/releases.test.ts.

import type { ArtistPage, FollowedArtist, NewRelease, ReleaseWatch } from '../../shared/types';

/** délai minimal entre deux vérifications */
export const CHECK_EVERY = 12 * 60 * 60 * 1000;
/** une nouveauté reste affichée sur l'accueil pendant 30 jours */
export const KEEP_FOUND = 30 * 24 * 60 * 60 * 1000;
/** sorties connues gardées par artiste */
const KNOWN_PER_ARTIST = 200;

/**
 * Albums et singles de la page d'un artiste. On ne lit que les deux premiers
 * rayons faits uniquement d'albums ou de singles (« Albums », « Singles et EP ») :
 * les rayons suivants peuvent contenir des albums d'autres artistes.
 */
export function artistReleases(page: ArtistPage, artist: Pick<FollowedArtist, 'id' | 'name'>, now = Date.now()): NewRelease[] {
  const shelves = page.shelves.filter((s) => s.items.length && s.items.every((i) => i.kind === 'album' || i.kind === 'single')).slice(0, 2);
  return shelves.flatMap((s) =>
    s.items.map((i) => ({
      id: i.id,
      kind: i.kind as 'album' | 'single',
      title: i.title,
      artistId: artist.id,
      artistName: page.name || artist.name,
      thumbnail: i.thumbnail,
      year: i.year,
      foundAt: now,
    })),
  );
}

/**
 * Compare les sorties d'un artiste avec celles déjà connues.
 * Premier passage pour un artiste (known absent) : tout est mémorisé, rien n'est
 * signalé. Ensuite, une sortie inconnue est nouvelle si elle date de cette année
 * ou de l'an dernier (une vieille sortie qui apparaît n'est pas une nouveauté).
 */
export function diffReleases(known: string[] | undefined, current: NewRelease[], year = new Date().getFullYear()): { known: string[]; fresh: NewRelease[] } {
  const ids = current.map((r) => r.id);
  const merged = [...new Set([...ids, ...(known || [])])].slice(0, KNOWN_PER_ARTIST);
  if (!known) return { known: merged, fresh: [] };
  const have = new Set(known);
  const fresh = current.filter((r) => !have.has(r.id) && (!r.year || Number(r.year) >= year - 1));
  return { known: merged, fresh };
}

/** Ajoute les nouveautés, oublie celles de plus de 30 jours et les artistes qui ne sont plus suivis. */
export function mergeWatch(prev: ReleaseWatch, followed: string[], updates: Record<string, string[]>, fresh: NewRelease[], now = Date.now()): ReleaseWatch {
  const follow = new Set(followed);
  const known: Record<string, string[]> = {};
  for (const id of followed) if (updates[id] || prev.known[id]) known[id] = updates[id] || prev.known[id];
  const seen = new Set<string>();
  const found = [...fresh, ...prev.found]
    .filter((r) => follow.has(r.artistId) && now - r.foundAt < KEEP_FOUND)
    .filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
    .slice(0, 50);
  return { checkedAt: now, known, found };
}
