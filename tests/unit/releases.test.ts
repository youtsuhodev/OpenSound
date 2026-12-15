import { describe, expect, it } from 'vitest';
import type { ArtistPage, NewRelease } from '../../shared/types';
import { parseArtist } from '../../electron/ytm-parse';
import { artistReleases, diffReleases, KEEP_FOUND, mergeWatch } from '../../src/lib/releases';
import artistFixture from '../fixtures/artist.json';

const rel = (id: string, year?: string, artistId = 'A', foundAt = 0): NewRelease => ({ id, kind: 'album', title: id, artistId, artistName: 'Artiste', year, foundAt });

describe('nouvelles sorties', () => {
  it('lit les albums et singles de la page d\'un artiste, pas les autres rayons', () => {
    const page = parseArtist(artistFixture, 'UCRr1xG_2WIDs18a6cIiCxeA');
    const list = artistReleases(page, { id: page.id, name: page.name });
    expect(list.length).toBeGreaterThan(3);
    expect(list.every((r) => r.kind === 'album' || r.kind === 'single')).toBe(true);
    expect(list.every((r) => r.artistId === page.id)).toBe(true);
    expect(new Set(list.map((r) => r.kind))).toEqual(new Set(['album', 'single']));
  });

  it('ignore un rayon mélangé (albums et playlists)', () => {
    const page: ArtistPage = {
      id: 'A',
      name: 'A',
      topSongs: [],
      shelves: [
        { title: 'Mix', items: [{ kind: 'album', id: 'x', title: 'x' }, { kind: 'playlist', id: 'p', title: 'p' }] },
        { title: 'Albums', items: [{ kind: 'album', id: 'y', title: 'y', year: '2024' }] },
      ],
    };
    expect(artistReleases(page, { id: 'A', name: 'A' }).map((r) => r.id)).toEqual(['y']);
  });

  it('premier passage : mémorise sans signaler', () => {
    const r = diffReleases(undefined, [rel('a', '2026'), rel('b', '2020')], 2026);
    expect(r.fresh).toEqual([]);
    expect(r.known.sort()).toEqual(['a', 'b']);
  });

  it('signale une sortie inconnue et récente, pas une vieille sortie qui apparaît', () => {
    const r = diffReleases(['a'], [rel('new', '2026'), rel('last-year', '2025'), rel('old', '2019'), rel('a', '2026'), rel('no-year')], 2026);
    expect(r.fresh.map((x) => x.id)).toEqual(['new', 'last-year', 'no-year']);
    expect(r.known).toContain('old');
  });

  it('garde 30 jours de nouveautés et oublie les artistes plus suivis', () => {
    const now = 10 * KEEP_FOUND;
    const prev = { checkedAt: 0, known: { A: ['1'], B: ['2'] }, found: [rel('old', '2026', 'A', now - KEEP_FOUND - 1), rel('keep', '2026', 'A', now - 1000), rel('gone', '2026', 'B', now)] };
    const w = mergeWatch(prev, ['A'], { A: ['1', 'n'] }, [rel('n', '2026', 'A', now)], now);
    expect(w.checkedAt).toBe(now);
    expect(w.known).toEqual({ A: ['1', 'n'] });
    expect(w.found.map((r) => r.id)).toEqual(['n', 'keep']);
  });
});
