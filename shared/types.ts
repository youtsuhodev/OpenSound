// Types partagés entre le processus principal (Electron) et l'interface (React).

export interface ArtistRef {
  name: string;
  id?: string; // browseId YouTube Music (UC…)
}

export interface AlbumRef {
  name: string;
  id?: string; // browseId (MPREb_…)
}

export interface Track {
  videoId: string;
  title: string;
  artists: ArtistRef[];
  album?: AlbumRef;
  duration?: number; // secondes
  thumbnail?: string;
  isVideo?: boolean;
}

export type ItemKind = 'song' | 'video' | 'album' | 'single' | 'artist' | 'playlist';

/** Élément affichable en carte ou en ligne (résultats, carrousels). */
export interface MediaItem {
  kind: ItemKind;
  id: string; // videoId pour song/video, browseId sinon
  title: string;
  subtitle?: string;
  thumbnail?: string;
  track?: Track; // présent pour song/video
  playlistId?: string; // pour lancer la lecture d'un album/playlist
  year?: string;
}

export interface Shelf {
  title: string;
  items: MediaItem[];
  browseId?: string; // lien « Tout afficher » quand YouTube Music en donne un
  params?: string;
}

export interface SearchResults {
  top?: MediaItem;
  songs: MediaItem[];
  videos: MediaItem[];
  albums: MediaItem[];
  artists: MediaItem[];
  playlists: MediaItem[];
}

export type SearchFilter = 'all' | 'songs' | 'videos' | 'albums' | 'artists' | 'playlists';

export interface AlbumPage {
  id: string;
  title: string;
  artists: ArtistRef[];
  year?: string;
  kindLabel?: string;
  thumbnail?: string;
  description?: string;
  playlistId?: string;
  tracks: Track[];
  related: Shelf[];
}

export interface PlaylistPage {
  id: string; // browseId VL…
  playlistId: string;
  title: string;
  author?: string;
  thumbnail?: string;
  description?: string;
  subtitle?: string;
  tracks: Track[];
}

export interface ArtistPage {
  id: string;
  name: string;
  thumbnail?: string;
  description?: string;
  audience?: string;
  radioPlaylistId?: string;
  radioVideoId?: string;
  shufflePlaylistId?: string;
  shuffleVideoId?: string;
  topSongs: Track[];
  shelves: Shelf[];
}

export interface LyricLine {
  time: number; // secondes
  text: string;
}

export interface Lyrics {
  source: string;
  synced: LyricLine[] | null;
  plain: string | null;
  instrumental?: boolean;
}

/** Titre rangé dans la bibliothèque (titres likés, playlists personnelles). */
export interface LibraryTrack extends Track {
  /** date d'ajout (absente pour les titres ajoutés avant la version qui l'enregistre) */
  addedAt?: number;
}

export interface UserPlaylist {
  id: string;
  name: string;
  description?: string;
  tracks: LibraryTrack[];
  createdAt: number;
  updatedAt: number;
}

export interface SavedCollection {
  kind: 'album' | 'playlist';
  id: string; // browseId
  title: string;
  subtitle?: string;
  thumbnail?: string;
  savedAt: number;
}

export interface FollowedArtist {
  id: string;
  name: string;
  thumbnail?: string;
  followedAt: number;
}

export interface HistoryEntry {
  track: Track;
  playedAt: number;
}

/** Nombre d'écoutes d'un titre (pour les playlists intelligentes). */
export interface PlayStat {
  track: Track;
  count: number;
  lastPlayedAt: number;
}

/** Sortie récente d'un artiste suivi, repérée par la vérification au démarrage. */
export interface NewRelease {
  id: string; // browseId de l'album ou du single
  kind: 'album' | 'single';
  title: string;
  artistId: string;
  artistName: string;
  thumbnail?: string;
  year?: string;
  foundAt: number;
}

export interface ReleaseWatch {
  /** dernière vérification complète */
  checkedAt: number;
  /** sorties déjà connues, par artiste suivi */
  known: Record<string, string[]>;
  /** nouveautés trouvées, les plus récentes en premier */
  found: NewRelease[];
}

export type RepeatMode = 'off' | 'all' | 'one';

/** Langue de l'interface : 'auto' suit la langue du système. */
export type UiLanguage = 'auto' | 'fr' | 'en';

export interface Settings {
  volume: number; // 0..1
  autoplay: boolean; // continuer avec une radio quand la file est finie
  discordRpc: boolean;
  checkUpdates: boolean; // vérifier les nouvelles versions au démarrage puis toutes les 6 h
  closeToTray: boolean; // fermer la fenêtre laisse l'app (et la musique) dans la zone de notification
  trayHintShown: boolean; // message « OpenSound continue en arrière-plan » déjà affiché
  playbackRate: number; // vitesse de lecture (1 = normale)
  releaseAlerts: boolean; // chercher les nouvelles sorties des artistes suivis
  uiLanguage: UiLanguage;
  language: string; // hl YouTube Music
  region: string; // gl YouTube Music
}

/** État de la recherche de mises à jour, envoyé par le processus principal. */
export interface UpdateStatus {
  state: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error';
  currentVersion: string;
  /** version trouvée sur GitHub */
  version?: string;
  /** progression du téléchargement, 0..100 */
  percent?: number;
  error?: string;
  /** true : téléchargement et installation automatiques (Windows, AppImage) */
  canInstall: boolean;
  /** page de téléchargement, pour les installations à faire à la main */
  releaseUrl: string;
}

export interface PlayerSnapshot {
  queue: Track[];
  index: number;
  position: number;
  shuffle: boolean;
  repeat: RepeatMode;
  /** ordre original quand le mode aléatoire est actif */
  originalQueue?: Track[];
}

export interface LibraryData {
  version: 1;
  liked: LibraryTrack[];
  playlists: UserPlaylist[];
  saved: SavedCollection[];
  artists: FollowedArtist[];
  history: HistoryEntry[];
  /** écoutes par videoId */
  stats: Record<string, PlayStat>;
  releases: ReleaseWatch;
  settings: Settings;
  player?: PlayerSnapshot;
}

export const DEFAULT_SETTINGS: Settings = {
  volume: 0.8,
  autoplay: true,
  discordRpc: false,
  checkUpdates: true,
  closeToTray: true,
  trayHintShown: false,
  playbackRate: 1,
  releaseAlerts: true,
  uiLanguage: 'auto',
  language: 'fr',
  region: 'FR',
};

/** État du lecteur envoyé par la fenêtre principale au processus principal (zone de notification, mini-lecteur, Discord). */
export interface NowPlaying {
  track: Track | null;
  /** le son joue vraiment */
  playing: boolean;
  /** l'utilisateur veut que ça joue (même pendant le chargement) */
  want: boolean;
  position: number;
  duration: number;
  /** langue de l'interface, pour le mini-lecteur */
  lang: 'fr' | 'en';
}

/** Morceau lu dans une playlist Spotify ou un fichier CSV, avant sa recherche sur YouTube Music. */
export interface ImportEntry {
  title: string;
  artist: string;
  album?: string;
  duration?: number; // secondes
}

export interface ImportSource {
  name: string;
  entries: ImportEntry[];
  /** la source a été tronquée (Spotify ne donne que 100 titres par lien) */
  truncated?: boolean;
}

export type PlayerCommand = { type: 'toggle' } | { type: 'next' } | { type: 'prev' } | { type: 'seek'; to: number };
