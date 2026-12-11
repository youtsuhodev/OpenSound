import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  bestThumb,
  parseAlbum,
  parseArtist,
  parseDuration,
  parseHome,
  parseNext,
  parsePlaylist,
  parseSearch,
  parseSubtitleRuns,
  parseSuggestions,
  continuationToken,
} from '../../electron/ytm-parse';

const fx = (n: string) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', `${n}.json`), 'utf-8'));
const VIDEO_ID = /^[\w-]{11}$/;

describe('utilitaires', () => {
  it('lit les durées', () => {
    expect(parseDuration('3:58')).toBe(238);
    expect(parseDuration('1:02:03')).toBe(3723);
    expect(parseDuration('abc')).toBeUndefined();
    expect(parseDuration(undefined)).toBeUndefined();
  });

  it('agrandit les miniatures googleusercontent', () => {
    const t = { thumbnails: [{ url: 'https://lh3.googleusercontent.com/x=w60-h60-l90-rj', width: 60 }, { url: 'https://lh3.googleusercontent.com/x=w120-h120-l90-rj', width: 120 }] };
    expect(bestThumb(t)).toBe('https://lh3.googleusercontent.com/x=w544-h544-l90-rj');
    expect(bestThumb({})).toBeUndefined();
  });

  it('découpe un sous-titre en artistes / album / durée', () => {
    const runs = [
      { text: 'Titre' },
      { text: ' • ' },
      { text: 'Daft Punk', navigationEndpoint: { browseEndpoint: { browseId: 'UC1', browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: 'MUSIC_PAGE_TYPE_ARTIST' } } } } },
      { text: ' • ' },
      { text: 'Discovery', navigationEndpoint: { browseEndpoint: { browseId: 'MPREb_1', browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: 'MUSIC_PAGE_TYPE_ALBUM' } } } } },
      { text: ' • ' },
      { text: '5:20' },
    ];
    const r = parseSubtitleRuns(runs);
    expect(r.label).toBe('Titre');
    expect(r.artists).toEqual([{ name: 'Daft Punk', id: 'UC1' }]);
    expect(r.album).toEqual({ name: 'Discovery', id: 'MPREb_1' });
    expect(r.duration).toBe(320);
  });

  it('reconnaît des artistes non liés', () => {
    const r = parseSubtitleRuns([{ text: 'Song' }, { text: ' • ' }, { text: 'Daft Punk & Pharrell Williams' }, { text: ' • ' }, { text: '12M plays' }]);
    expect(r.artists.map((a) => a.name)).toEqual(['Daft Punk', 'Pharrell Williams']);
    expect(r.stat).toBe('12M plays');
  });
});

describe('recherche', () => {
  it('« tout » : meilleur résultat et catégories', () => {
    const r = parseSearch(fx('search_all'));
    expect(r.top?.kind).toBe('artist');
    expect(r.top?.title).toBe('Daft Punk');
    expect(r.songs.length).toBeGreaterThan(2);
    expect(r.albums.length).toBeGreaterThan(0);
    expect(r.artists.length).toBeGreaterThan(0);
    expect(r.playlists.length).toBeGreaterThan(0);
    for (const s of r.songs) {
      expect(s.id).toMatch(VIDEO_ID);
      expect(s.track?.artists.length).toBeGreaterThan(0);
    }
    for (const a of r.albums) expect(a.id).toMatch(/^MPRE/);
    for (const a of r.artists) expect(a.id).toMatch(/^UC/);
    for (const p of r.playlists) expect(p.id).toMatch(/^VL/);
    // pas de doublons
    const ids = r.songs.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('filtre « titres » : métadonnées complètes', () => {
    const r = parseSearch(fx('search_songs'));
    expect(r.songs.length).toBeGreaterThanOrEqual(10);
    const first = r.songs[0].track!;
    expect(first.title).toMatch(/lucky/i);
    expect(first.duration).toBeGreaterThan(60);
    expect(first.album?.id).toMatch(/^MPRE/);
    expect(first.thumbnail).toMatch(/^https:/);
    expect(first.isVideo).toBe(false);
  });

  it('suggestions', () => {
    const s = parseSuggestions(fx('suggestions'));
    expect(s.length).toBeGreaterThan(2);
    expect(s[0].toLowerCase()).toContain('daft');
  });
});

describe('pages', () => {
  it('album', () => {
    const a = parseAlbum(fx('album'), 'MPREb_K8qWMWVqXGi');
    expect(a.title).toBe('Random Access Memories');
    expect(a.artists[0].name).toBe('Daft Punk');
    expect(a.year).toBe('2013');
    expect(a.tracks).toHaveLength(13);
    expect(a.playlistId).toMatch(/^OLAK/);
    for (const t of a.tracks) {
      expect(t.videoId).toMatch(VIDEO_ID);
      expect(t.album?.id).toBe('MPREb_K8qWMWVqXGi');
      expect(t.duration).toBeGreaterThan(0);
      expect(t.thumbnail).toBeTruthy();
      expect(t.isVideo).toBe(false);
    }
  });

  it('artiste', () => {
    const a = parseArtist(fx('artist'), 'UCRr1xG_2WIDs18a6cIiCxeA');
    expect(a.name).toBe('Daft Punk');
    expect(a.topSongs.length).toBeGreaterThanOrEqual(5);
    expect(a.radioPlaylistId).toBeTruthy();
    expect(a.thumbnail).toMatch(/^https:/);
    const kinds = a.shelves.flatMap((s) => s.items.map((i) => i.kind));
    expect(kinds).toContain('album');
    expect(kinds).toContain('artist');
  });

  it('playlist', () => {
    const p = parsePlaylist(fx('playlist'), 'VLRDCLAK5uy_n20FRYQXNt1p1wS55Nj2r14IouO5weaYU');
    expect(p.title).toBe('Presenting Daft Punk');
    expect(p.playlistId).toBe('RDCLAK5uy_n20FRYQXNt1p1wS55Nj2r14IouO5weaYU');
    expect(p.tracks.length).toBeGreaterThan(20);
    for (const t of p.tracks) expect(t.videoId).toMatch(VIDEO_ID);
  });

  it('file « à suivre » (radio)', () => {
    const n = parseNext(fx('next'));
    expect(n.tracks.length).toBeGreaterThan(20);
    expect(n.tracks[0].videoId).toBe('4D7u5KF7SP8');
    expect(n.continuation).toBeTruthy();
    for (const t of n.tracks) {
      expect(t.title).toBeTruthy();
      expect(t.artists.length).toBeGreaterThan(0);
    }
  });

  it('accueil', () => {
    const h = parseHome(fx('home'));
    expect(h.shelves.length).toBeGreaterThan(1);
    for (const s of h.shelves) {
      expect(s.title).toBeTruthy();
      expect(s.items.length).toBeGreaterThan(0);
    }
    expect(h.continuation).toBeTruthy();
    expect(continuationToken(fx('playlist'))).toBeTruthy();
  });

  it('résiste aux réponses vides', () => {
    expect(parseSearch({})).toEqual({ songs: [], videos: [], albums: [], artists: [], playlists: [] });
    expect(parseAlbum({}, 'x').tracks).toEqual([]);
    expect(parseArtist({}, 'x').topSongs).toEqual([]);
    expect(parseNext({}).tracks).toEqual([]);
    expect(parseHome({}).shelves).toEqual([]);
  });
});
