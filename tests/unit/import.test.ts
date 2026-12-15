import { describe, expect, it } from 'vitest';
import { parseSpotifyEmbed, SPOTIFY_ERRORS } from '../../electron/spotify';
import { pickMatch, resembles } from '../../src/lib/importer';
import { entriesFromCsv, entriesFromFile, entriesFromText, parseCsv, parseImportLink } from '../../src/lib/importParse';

describe('import de playlists', () => {
  it('reconnaît les liens Spotify et YouTube', () => {
    expect(parseImportLink('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc')).toEqual({ kind: 'spotify', type: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' });
    expect(parseImportLink('https://open.spotify.com/intl-fr/album/4m2880jivSbbyEGAKfITCa')).toEqual({ kind: 'spotify', type: 'album', id: '4m2880jivSbbyEGAKfITCa' });
    expect(parseImportLink('spotify:playlist:37i9dQZF1DXcBWIGoYBM5M')).toMatchObject({ kind: 'spotify', type: 'playlist' });
    expect(parseImportLink('https://music.youtube.com/playlist?list=PLabcdefghijklmnop')).toEqual({ kind: 'youtube', playlistId: 'PLabcdefghijklmnop' });
    expect(parseImportLink('https://www.youtube.com/watch?v=xyz&list=OLAK5uy_abcdefghijk')).toEqual({ kind: 'youtube', playlistId: 'OLAK5uy_abcdefghijk' });
    expect(parseImportLink('VLPLabcdefghijklmnop')).toEqual({ kind: 'youtube', playlistId: 'PLabcdefghijklmnop' });
    expect(parseImportLink('https://open.spotify.com/track/0KZi2EIPlUGzm75Mcp9MGo')).toBeNull();
    expect(parseImportLink('bonjour')).toBeNull();
  });

  it('découpe un CSV avec guillemets, virgules et retours à la ligne', () => {
    expect(parseCsv('a,b\n"x, y","z ""q"""\r\n"multi\nligne",2\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'z "q"'],
      ['multi\nligne', '2'],
    ]);
    expect(parseCsv('titre;artiste\nA;B')).toEqual([
      ['titre', 'artiste'],
      ['A', 'B'],
    ]);
  });

  it('lit un export Exportify', () => {
    const csv = '﻿"Track URI","Track Name","Artist Name(s)","Album Name","Duration (ms)"\n"spotify:track:1","Get Lucky","Daft Punk,Pharrell Williams","Random Access Memories","369000"\n';
    expect(entriesFromCsv(csv)).toEqual([{ title: 'Get Lucky', artist: 'Daft Punk', album: 'Random Access Memories', duration: 369 }]);
  });

  it('lit un CSV français avec une durée en minutes', () => {
    expect(entriesFromCsv('Titre;Artiste;Durée\nOne More Time;Daft Punk;5:20\n')).toEqual([{ title: 'One More Time', artist: 'Daft Punk', album: undefined, duration: 320 }]);
  });

  it('refuse un CSV sans colonnes titre et artiste', () => {
    expect(entriesFromCsv('a,b\n1,2')).toEqual([]);
  });

  it('lit un fichier texte « Artiste - Titre »', () => {
    expect(entriesFromText('Daft Punk - One More Time\n\nJustice – D.A.N.C.E.\nSans artiste')).toEqual([
      { artist: 'Daft Punk', title: 'One More Time' },
      { artist: 'Justice', title: 'D.A.N.C.E.' },
      { artist: '', title: 'Sans artiste' },
    ]);
    expect(entriesFromFile('liste.txt', 'Daft Punk - One More Time')).toHaveLength(1);
  });

  it('lit la page intégrable de Spotify', () => {
    const data = {
      props: {
        pageProps: {
          state: {
            data: {
              entity: {
                type: 'playlist',
                name: 'Ma playlist',
                trackList: [
                  { title: 'Get Lucky', subtitle: 'Daft Punk, Pharrell Williams', duration: 369000 },
                  { title: 'Sans durée', subtitle: 'X' },
                ],
              },
            },
          },
        },
      },
    };
    const html = `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script></html>`;
    expect(parseSpotifyEmbed(html)).toEqual({
      name: 'Ma playlist',
      truncated: false,
      entries: [
        { title: 'Get Lucky', artist: 'Daft Punk', album: undefined, duration: 369 },
        { title: 'Sans durée', artist: 'X', album: undefined, duration: undefined },
      ],
    });
    expect(() => parseSpotifyEmbed('<html></html>')).toThrow(SPOTIFY_ERRORS.unreadable);
  });

  it('préfère le résultat à la bonne durée', () => {
    const t = (id: string, duration?: number) => ({ videoId: id, title: 'Get Lucky', artists: [{ name: 'Daft Punk' }], duration });
    const e = { title: 'Get Lucky', artist: 'Daft Punk', duration: 200 };
    expect(pickMatch(e, [t('a', 400), t('b', 205)])?.videoId).toBe('b');
    expect(pickMatch(e, [t('a', 400)])?.videoId).toBe('a');
    expect(pickMatch(e, [])).toBeNull();
  });

  it('refuse un résultat qui ne ressemble pas à la ligne importée', () => {
    const t = (title: string, artist: string) => ({ videoId: title, title, artists: [{ name: artist }] });
    expect(resembles({ title: 'Get Lucky (feat. Pharrell Williams)', artist: 'Daft Punk' }, t('Get Lucky (feat. Pharrell Williams and Nile Rodgers)', 'Daft Punk'))).toBe(true);
    expect(resembles({ title: 'Été', artist: 'Angèle' }, t('ete', 'Angele'))).toBe(true);
    expect(resembles({ title: 'zzqx introuvable qqzx', artist: 'personne' }, t('Never Gonna Give You Up', 'Rick Astley'))).toBe(false);
    // Même titre, autre artiste : refusé, sauf si le titre correspond presque entièrement
    expect(resembles({ title: 'Hello world song', artist: 'Adele' }, t('Hello song', 'Lionel Richie'))).toBe(false);
    expect(resembles({ title: 'Hello', artist: 'Adele' }, t('Hello', 'Lionel Richie'))).toBe(true);
    // Titre sans lettres latines exploitables : on fait confiance à la recherche
    expect(resembles({ title: '♪', artist: 'x' }, t('n importe quoi', 'y'))).toBe(true);
    expect(resembles({ title: '夜に駆ける', artist: 'YOASOBI' }, t('夜に駆ける', 'YOASOBI'))).toBe(true);
    expect(pickMatch({ title: 'zzqx', artist: 'personne' }, [t('Never Gonna Give You Up', 'Rick Astley')])).toBeNull();
  });
});
