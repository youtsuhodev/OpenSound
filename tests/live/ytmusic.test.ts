// Tests en conditions réelles (réseau) : vérifient que YouTube Music répond
// toujours dans un format que l'app sait lire.
import { describe, expect, it } from 'vitest';
import { getLyrics } from '../../electron/lyrics';
import { YTMusic } from '../../electron/ytmusic';

const y = new YTMusic('fr', 'FR');
const VIDEO_ID = /^[\w-]{11}$/;

describe('YouTube Music (en ligne)', () => {
  it('recherche globale', async () => {
    const r = await y.search('stromae');
    expect(r.top).toBeTruthy();
    expect(r.songs.length + r.videos.length).toBeGreaterThan(0);
    expect(r.albums.length + r.artists.length).toBeGreaterThan(0);
  });

  it('recherche filtrée par titres, albums, artistes, playlists, clips', async () => {
    const [songs, albums, artists, playlists, videos] = await Promise.all([
      y.search('papaoutai', 'songs'),
      y.search('racine carrée', 'albums'),
      y.search('angèle', 'artists'),
      y.search('rap français', 'playlists'),
      y.search('alors on danse', 'videos'),
    ]);
    expect(songs.songs.length).toBeGreaterThan(5);
    expect(songs.songs[0].track!.videoId).toMatch(VIDEO_ID);
    expect(albums.albums.length).toBeGreaterThan(0);
    expect(artists.artists.length).toBeGreaterThan(0);
    expect(playlists.playlists.length).toBeGreaterThan(0);
    expect(videos.videos.length).toBeGreaterThan(0);
  });

  it('suggestions', async () => {
    const s = await y.suggestions('stro');
    expect(s.length).toBeGreaterThan(0);
  });

  it('album, artiste et « tout afficher »', async () => {
    const r = await y.search('racine carrée stromae', 'albums');
    const album = await y.album(r.albums[0].id);
    expect(album.title).toBeTruthy();
    expect(album.tracks.length).toBeGreaterThan(3);
    const artistId = album.artists.find((a) => a.id)!.id!;
    const artist = await y.artist(artistId);
    expect(artist.name).toBeTruthy();
    expect(artist.topSongs.length).toBeGreaterThan(0);
    expect(artist.shelves.length).toBeGreaterThan(0);
    const more = artist.shelves.find((s) => s.browseId && !s.browseId.startsWith('VL'));
    if (more) {
      const shelf = await y.browseShelf(more.browseId!, more.params);
      expect(shelf.flatMap((s) => s.items).length).toBeGreaterThan(0);
    }
  });

  it('playlist longue avec pagination', async () => {
    const r = await y.search('top 100 france', 'playlists');
    const p = await y.playlist(r.playlists[0].id, 250);
    expect(p.tracks.length).toBeGreaterThan(20);
    const ids = new Set(p.tracks.map((t) => t.videoId));
    expect(ids.size).toBeGreaterThan(p.tracks.length * 0.9);
  });

  it('radio à partir d’un titre et contenu d’un album', async () => {
    const radio = await y.upNext('4D7u5KF7SP8');
    expect(radio.length).toBeGreaterThan(20);
    expect(radio[0].videoId).toBe('4D7u5KF7SP8');
    const album = await y.album('MPREb_K8qWMWVqXGi');
    const q = await y.upNext(undefined, album.playlistId);
    expect(q.length).toBeGreaterThanOrEqual(13);
  });

  it('accueil avec plusieurs rayons', async () => {
    const h = await y.home();
    expect(h.length).toBeGreaterThan(3);
  });

  it('paroles synchronisées (LRCLIB)', async () => {
    const l = await getLyrics('Get Lucky (feat. Pharrell Williams and Nile Rodgers)', 'Daft Punk', 369);
    expect(l?.synced?.length || l?.plain?.length).toBeTruthy();
    const none = await getLyrics('zzzz titre qui nexiste pas qwerty', 'personne inconnue');
    expect(none).toBeNull();
  });
});
