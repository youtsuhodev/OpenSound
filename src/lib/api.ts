// Accès typé au pont Electron (window.api), avec erreurs lisibles.
import type {
  AlbumPage,
  ArtistPage,
  ImportSource,
  LibraryData,
  Lyrics,
  PlaylistPage,
  SearchFilter,
  SearchResults,
  Shelf,
  Track,
  UpdateStatus,
  PlayerCommand,
  NowPlaying,
  Settings,
} from '../../shared/types';
import type { Contributor } from '../../shared/project';

export interface AppInfo {
  version: string;
  dataPath: string;
  electron: string;
  /** système, par exemple « Windows_NT 10.0.26100 (x64) » */
  os: string;
}

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

interface Bridge {
  platform: string;
  ytm: {
    search(q: string, filter?: SearchFilter): Promise<Result<SearchResults>>;
    suggestions(q: string): Promise<Result<string[]>>;
    home(): Promise<Result<Shelf[]>>;
    album(id: string): Promise<Result<AlbumPage>>;
    artist(id: string): Promise<Result<ArtistPage>>;
    playlist(id: string): Promise<Result<PlaylistPage>>;
    shelf(id: string, params?: string): Promise<Result<Shelf[]>>;
    upNext(videoId?: string, playlistId?: string): Promise<Result<Track[]>>;
  };
  lyrics(t: Track): Promise<Result<Lyrics | null>>;
  import: {
    spotify(type: 'playlist' | 'album', id: string): Promise<Result<ImportSource>>;
  };
  library: {
    get(): Promise<LibraryData>;
    set(d: LibraryData): Promise<boolean>;
    export(): Promise<Result<string>>;
    import(): Promise<Result<LibraryData>>;
  };
  player: {
    sendState(s: NowPlaying): void;
    onCommand(cb: (c: PlayerCommand) => void): () => void;
    command(c: PlayerCommand): void;
    getState(): Promise<NowPlaying | null>;
    onState(cb: (s: NowPlaying) => void): () => void;
  };
  youtube: {
    signedIn(): Promise<boolean>;
    signIn(): Promise<void>;
    signOut(): Promise<void>;
    loginRequired(): Promise<boolean>;
    onAccount(cb: (signedIn: boolean) => void): () => void;
  };
  window: {
    mini(action: 'open' | 'close' | 'toggle'): void;
    showMain(): void;
  };
  onSettingsPatch(cb: (p: Partial<Settings>) => void): () => void;
  app: {
    info(): Promise<AppInfo>;
    openExternal(url: string): Promise<void>;
    openDataFolder(): Promise<void>;
    copy(text: string): Promise<void>;
    contributors(): Promise<Contributor[]>;
  };
  update: {
    get(): Promise<UpdateStatus>;
    check(): Promise<UpdateStatus>;
    install(): Promise<void>;
    onStatus(cb: (s: UpdateStatus) => void): () => void;
  };
}

declare global {
  interface Window {
    api: Bridge;
  }
}

export const bridge = (): Bridge => window.api;

async function unwrap<T>(p: Promise<Result<T>>): Promise<T> {
  const r = await p;
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

export const ytm = {
  search: (q: string, f: SearchFilter = 'all') => unwrap(bridge().ytm.search(q, f)),
  suggestions: (q: string) => unwrap(bridge().ytm.suggestions(q)),
  home: () => unwrap(bridge().ytm.home()),
  album: (id: string) => unwrap(bridge().ytm.album(id)),
  artist: (id: string) => unwrap(bridge().ytm.artist(id)),
  playlist: (id: string) => unwrap(bridge().ytm.playlist(id)),
  shelf: (id: string, params?: string) => unwrap(bridge().ytm.shelf(id, params)),
  upNext: (videoId?: string, playlistId?: string) => unwrap(bridge().ytm.upNext(videoId, playlistId)),
};

export const getLyrics = (t: Track) => unwrap(bridge().lyrics(t));
export const fetchSpotify = (type: 'playlist' | 'album', id: string) => unwrap(bridge().import.spotify(type, id));
