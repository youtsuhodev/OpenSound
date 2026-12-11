// Client minimal de l'API interne de YouTube Music. Aucune dépendance externe.

import type { AlbumPage, ArtistPage, PlaylistPage, SearchFilter, SearchResults, Shelf, Track } from '../shared/types';
import {
  continuationToken,
  findAll,
  parseAlbum,
  parseArtist,
  parseHome,
  parseNext,
  parsePlaylist,
  parsePlaylistTracks,
  parseSearch,
  parseShelves,
  parseSuggestions,
} from './ytm-parse';

const ORIGIN = 'https://music.youtube.com';
const FALLBACK_VERSION = '1.20251201.01.00';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

// Paramètres de filtre de la recherche YouTube Music (onglets).
export const SEARCH_PARAMS: Record<Exclude<SearchFilter, 'all'>, string> = {
  songs: 'EgWKAQIIAWoSEAUQCRAEEAMQChAQEBUQDhAR',
  videos: 'EgWKAQIQAWoSEAUQCRAEEAMQChAQEBUQDhAR',
  albums: 'EgWKAQIYAWoSEAUQCRAEEAMQChAQEBUQDhAR',
  artists: 'EgWKAQIgAWoSEAUQCRAEEAMQChAQEBUQDhAR',
  playlists: 'EgeKAQQoADgBahIQBRAJEAQQAxAKEBAQFRAOEBE%3D',
};

interface CacheEntry {
  at: number;
  value: unknown;
}

export class YTMusic {
  private clientVersion = FALLBACK_VERSION;
  private visitorData?: string;
  private initPromise?: Promise<void>;
  private cache = new Map<string, CacheEntry>();

  constructor(
    public hl = 'fr',
    public gl = 'FR',
  ) {}

  setLocale(hl: string, gl: string) {
    if (hl !== this.hl || gl !== this.gl) {
      this.hl = hl;
      this.gl = gl;
      this.cache.clear();
    }
  }

  /** Récupère la version du client et le visitorData depuis la page d'accueil. */
  private init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = (async () => {
        try {
          const res = await fetch(ORIGIN + '/', {
            headers: { 'User-Agent': UA, Cookie: 'SOCS=CAI; CONSENT=YES+1', 'Accept-Language': this.hl },
          });
          const html = await res.text();
          const v = html.match(/"INNERTUBE_CLIENT_VERSION":"([\d.]+)"/);
          if (v) this.clientVersion = v[1];
          const vd = html.match(/"VISITOR_DATA":"([^"]+)"/);
          if (vd) this.visitorData = vd[1];
        } catch {
          // On garde la version de secours.
        }
      })();
    }
    return this.initPromise;
  }

  async call(endpoint: string, body: Record<string, unknown>, query = ''): Promise<any> {
    await this.init();
    const payload = {
      context: {
        client: {
          clientName: 'WEB_REMIX',
          clientVersion: this.clientVersion,
          hl: this.hl,
          gl: this.gl,
          visitorData: this.visitorData,
        },
        user: { lockedSafetyMode: false },
      },
      ...body,
    };
    let lastErr: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(`${ORIGIN}/youtubei/v1/${endpoint}?prettyPrint=false${query}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': UA,
            Origin: ORIGIN,
            Referer: ORIGIN + '/',
            'X-Youtube-Client-Name': '67',
            'X-Youtube-Client-Version': this.clientVersion,
            ...(this.visitorData ? { 'X-Goog-Visitor-Id': this.visitorData } : {}),
            Cookie: 'SOCS=CAI',
          },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(`YouTube Music a répondu ${res.status}`);
        return await res.json();
      } catch (e) {
        lastErr = e;
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  }

  private async cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
    const value = await fn();
    this.cache.set(key, { at: Date.now(), value });
    if (this.cache.size > 300) this.cache.delete(this.cache.keys().next().value!);
    return value;
  }

  private continuation(endpoint: string, token: string) {
    const t = encodeURIComponent(token);
    return this.call(endpoint, {}, `&ctoken=${t}&continuation=${t}&type=next`);
  }

  // ---------- API publique ----------

  search(query: string, filter: SearchFilter = 'all'): Promise<SearchResults> {
    const q = query.trim();
    return this.cached(`search:${filter}:${q}`, 10 * 60_000, async () => {
      const body: Record<string, unknown> = { query: q };
      if (filter !== 'all') body.params = decodeURIComponent(SEARCH_PARAMS[filter]);
      const root = await this.call('search', body);
      return parseSearch(root);
    });
  }

  async suggestions(input: string): Promise<string[]> {
    if (!input.trim()) return [];
    const root = await this.call('music/get_search_suggestions', { input });
    return parseSuggestions(root).slice(0, 8);
  }

  home(): Promise<Shelf[]> {
    return this.cached('home', 30 * 60_000, async () => {
      const first = parseHome(await this.call('browse', { browseId: 'FEmusic_home' }));
      const shelves = [...first.shelves];
      let token = first.continuation;
      for (let i = 0; i < 3 && token; i++) {
        const next = parseHome(await this.continuation('browse', token));
        shelves.push(...next.shelves);
        token = next.continuation;
      }
      return shelves;
    });
  }

  album(browseId: string): Promise<AlbumPage> {
    return this.cached(`album:${browseId}`, 60 * 60_000, async () => parseAlbum(await this.call('browse', { browseId }), browseId));
  }

  /** Accepte un browseId VL… ou un playlistId brut. */
  playlist(id: string, maxTracks = 500): Promise<PlaylistPage> {
    const browseId = id.startsWith('VL') ? id : 'VL' + id;
    return this.cached(`playlist:${browseId}`, 30 * 60_000, async () => {
      const root = await this.call('browse', { browseId });
      const page = parsePlaylist(root, browseId);
      let token = continuationToken(root);
      while (token && page.tracks.length < maxTracks) {
        const more = await this.continuation('browse', token);
        const tracks = parsePlaylistTracks(more);
        if (!tracks.length) break;
        page.tracks.push(...tracks);
        token = continuationToken(more);
      }
      return page;
    });
  }

  artist(browseId: string): Promise<ArtistPage> {
    return this.cached(`artist:${browseId}`, 60 * 60_000, async () => parseArtist(await this.call('browse', { browseId }), browseId));
  }

  /** Rayon « Tout afficher » (albums d'un artiste, etc.). */
  browseShelf(browseId: string, params?: string): Promise<Shelf[]> {
    return this.cached(`shelf:${browseId}:${params}`, 60 * 60_000, async () => {
      const root = await this.call('browse', { browseId, ...(params ? { params } : {}) });
      const shelves = parseShelves(root);
      // Les grilles (gridRenderer) ne sont pas des rayons : on les convertit.
      const grids = findAll(root, 'gridRenderer');
      for (const g of grids) {
        const items = parseShelves({ musicCarouselShelfRenderer: { contents: g.items } })[0]?.items || [];
        if (items.length) shelves.push({ title: '', items });
      }
      return shelves;
    });
  }

  /**
   * File « À suivre » : radio à partir d'un titre, ou contenu d'un album/playlist.
   * Sans playlistId, YouTube Music génère une radio (RDAMVM + videoId).
   */
  async upNext(videoId?: string, playlistId?: string, limit = 50): Promise<Track[]> {
    const body: Record<string, unknown> = {
      enablePersistentPlaylistPanel: true,
      isAudioOnly: true,
      tunerSettingValue: 'AUTOMIX_SETTING_NORMAL',
    };
    if (videoId) body.videoId = videoId;
    body.playlistId = playlistId || (videoId ? 'RDAMVM' + videoId : undefined);
    const first = parseNext(await this.call('next', body));
    const tracks = [...first.tracks];
    let token = first.continuation;
    while (token && tracks.length < limit) {
      const more = parseNext(await this.call('next', { ...body, continuation: token }));
      if (!more.tracks.length) break;
      tracks.push(...more.tracks);
      token = more.continuation;
    }
    // Dédoublonnage (la radio peut répéter des titres)
    const seen = new Set<string>();
    return tracks.filter((t) => (seen.has(t.videoId) ? false : (seen.add(t.videoId), true))).slice(0, limit);
  }
}
