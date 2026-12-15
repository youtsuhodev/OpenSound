import { describe, expect, it } from 'vitest';
import type { LibraryTrack, PlayStat, UserPlaylist } from '../../shared/types';
import { FORGOTTEN_AFTER, forgotten, mostPlayed, recentlyAdded } from '../../src/lib/smart';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;
const tr = (id: string, addedAt?: number): LibraryTrack => ({ videoId: id, title: id, artists: [], ...(addedAt ? { addedAt } : {}) });
const stat = (id: string, count: number, lastPlayedAt: number): PlayStat => ({ track: tr(id), count, lastPlayedAt });
const pl = (tracks: LibraryTrack[]): UserPlaylist => ({ id: 'p', name: 'P', tracks, createdAt: 0, updatedAt: 0 });

describe('playlists intelligentes', () => {
  it('les plus écoutés : par nombre puis par écoute la plus récente', () => {
    const stats = { a: stat('a', 2, 10), b: stat('b', 5, 1), c: stat('c', 2, 20) };
    expect(mostPlayed(stats).map((t) => t.videoId)).toEqual(['b', 'c', 'a']);
    expect(mostPlayed(stats, 1)).toHaveLength(1);
  });

  it('ajoutés récemment : date la plus récente, sans doublon, titres sans date à la fin', () => {
    const src = {
      liked: [tr('old1'), tr('a', NOW - 5 * DAY)],
      playlists: [pl([tr('b', NOW - DAY), tr('a', NOW), tr('old2')])],
      stats: {},
    };
    expect(recentlyAdded(src).map((t) => t.videoId)).toEqual(['a', 'b', 'old1', 'old2']);
  });

  it('pas écoutés depuis 30 jours : dernière écoute, sinon date d\'ajout', () => {
    const src = {
      liked: [tr('played-long-ago', NOW - 90 * DAY), tr('played-yesterday', NOW - 90 * DAY), tr('added-yesterday', NOW - DAY), tr('never-played-old', NOW - 40 * DAY), tr('legacy')],
      playlists: [],
      stats: {
        'played-long-ago': stat('played-long-ago', 3, NOW - 60 * DAY),
        'played-yesterday': stat('played-yesterday', 1, NOW - DAY),
      },
    };
    expect(forgotten(src, NOW).map((t) => t.videoId)).toEqual(['legacy', 'played-long-ago', 'never-played-old']);
  });

  it('pile 30 jours compte comme oublié', () => {
    const src = { liked: [tr('x', NOW - FORGOTTEN_AFTER)], playlists: [], stats: {} };
    expect(forgotten(src, NOW)).toHaveLength(1);
  });
});
