// Bibliothèque personnelle (titres likés, playlists, albums, artistes, historique).
// Source de vérité dans l'interface ; sauvegardée sur disque par le processus principal.

import { create } from 'zustand';
import { getT, setUiLanguage } from '../i18n';
import {
  DEFAULT_SETTINGS,
  type FollowedArtist,
  type LibraryData,
  type PlayerSnapshot,
  type SavedCollection,
  type Settings,
  type Track,
  type UserPlaylist,
} from '../../shared/types';
import { bridge } from '../lib/api';
import { uid } from '../lib/format';

interface LibraryState extends LibraryData {
  loaded: boolean;
  load(): Promise<void>;
  replace(d: LibraryData): void;

  isLiked(videoId: string): boolean;
  toggleLike(t: Track): boolean;

  createPlaylist(name: string, tracks?: Track[]): string;
  renamePlaylist(id: string, name: string, description?: string): void;
  deletePlaylist(id: string): void;
  addToPlaylist(id: string, tracks: Track[]): number;
  removeFromPlaylist(id: string, index: number): void;
  movePlaylistTrack(id: string, from: number, to: number): void;

  isSaved(id: string): boolean;
  toggleSaved(c: Omit<SavedCollection, 'savedAt'>): boolean;

  isFollowing(id: string): boolean;
  toggleFollow(a: Omit<FollowedArtist, 'followedAt'>): boolean;

  addHistory(t: Track): void;
  clearHistory(): void;

  updateSettings(p: Partial<Settings>): void;
  savePlayer(p: PlayerSnapshot): void;
}

/** Copie légère d'un titre (sans champs inutiles). */
const slim = (t: Track): Track => ({
  videoId: t.videoId,
  title: t.title,
  artists: t.artists || [],
  album: t.album,
  duration: t.duration,
  thumbnail: t.thumbnail,
  isVideo: t.isVideo,
});

const empty: LibraryData = {
  version: 1,
  liked: [],
  playlists: [],
  saved: [],
  artists: [],
  history: [],
  settings: { ...DEFAULT_SETTINGS },
};

export const useLibrary = create<LibraryState>((set, get) => ({
  ...empty,
  loaded: false,

  async load() {
    const d = await bridge().library.get();
    set({ ...d, loaded: true });
  },
  replace(d) {
    set({ ...d });
  },

  isLiked: (id) => get().liked.some((t) => t.videoId === id),
  toggleLike(t) {
    const liked = get().isLiked(t.videoId);
    set((s) => ({ liked: liked ? s.liked.filter((x) => x.videoId !== t.videoId) : [slim(t), ...s.liked] }));
    return !liked;
  },

  createPlaylist(name, tracks = []) {
    const id = uid();
    const now = Date.now();
    const p: UserPlaylist = { id, name: name.trim() || getT().playlist.newPlaylist, tracks: tracks.map(slim), createdAt: now, updatedAt: now };
    set((s) => ({ playlists: [p, ...s.playlists] }));
    return id;
  },
  renamePlaylist(id, name, description) {
    set((s) => ({
      playlists: s.playlists.map((p) =>
        p.id === id ? { ...p, name: name.trim() || p.name, description: description ?? p.description, updatedAt: Date.now() } : p,
      ),
    }));
  },
  deletePlaylist(id) {
    set((s) => ({ playlists: s.playlists.filter((p) => p.id !== id) }));
  },
  addToPlaylist(id, tracks) {
    let added = 0;
    set((s) => ({
      playlists: s.playlists.map((p) => {
        if (p.id !== id) return p;
        const have = new Set(p.tracks.map((t) => t.videoId));
        const fresh = tracks.filter((t) => !have.has(t.videoId) && (have.add(t.videoId), true)).map(slim);
        added = fresh.length;
        return { ...p, tracks: [...p.tracks, ...fresh], updatedAt: Date.now() };
      }),
    }));
    return added;
  },
  removeFromPlaylist(id, index) {
    set((s) => ({
      playlists: s.playlists.map((p) => (p.id === id ? { ...p, tracks: p.tracks.filter((_, i) => i !== index), updatedAt: Date.now() } : p)),
    }));
  },
  movePlaylistTrack(id, from, to) {
    set((s) => ({
      playlists: s.playlists.map((p) => {
        if (p.id !== id || from === to || to < 0 || to >= p.tracks.length) return p;
        const tracks = p.tracks.slice();
        const [t] = tracks.splice(from, 1);
        tracks.splice(to, 0, t);
        return { ...p, tracks, updatedAt: Date.now() };
      }),
    }));
  },

  isSaved: (id) => get().saved.some((c) => c.id === id),
  toggleSaved(c) {
    const saved = get().isSaved(c.id);
    set((s) => ({ saved: saved ? s.saved.filter((x) => x.id !== c.id) : [{ ...c, savedAt: Date.now() }, ...s.saved] }));
    return !saved;
  },

  isFollowing: (id) => get().artists.some((a) => a.id === id),
  toggleFollow(a) {
    const on = get().isFollowing(a.id);
    set((s) => ({ artists: on ? s.artists.filter((x) => x.id !== a.id) : [{ ...a, followedAt: Date.now() }, ...s.artists] }));
    return !on;
  },

  addHistory(t) {
    set((s) => ({ history: [{ track: slim(t), playedAt: Date.now() }, ...s.history.filter((h) => h.track.videoId !== t.videoId)].slice(0, 300) }));
  },
  clearHistory: () => set({ history: [] }),

  updateSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
  savePlayer: (player) => set({ player }),
}));

/** Extrait les données à enregistrer. */
export function snapshot(s: LibraryState): LibraryData {
  return {
    version: 1,
    liked: s.liked,
    playlists: s.playlists,
    saved: s.saved,
    artists: s.artists,
    history: s.history,
    settings: s.settings,
    player: s.player,
  };
}

// La langue de l'interface suit le réglage.
useLibrary.subscribe((s, prev) => {
  if (s.settings.uiLanguage !== prev.settings.uiLanguage || s.loaded !== prev.loaded) setUiLanguage(s.settings.uiLanguage);
});

/** Sauvegarde automatique à chaque modification (regroupée). */
let saveTimer: ReturnType<typeof setTimeout> | undefined;
useLibrary.subscribe((s, prev) => {
  if (!s.loaded || !prev.loaded) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => bridge().library.set(snapshot(useLibrary.getState())), 250);
});

/** Envoie tout de suite les modifications en attente (avant un export, par exemple). */
export async function saveNow(): Promise<void> {
  clearTimeout(saveTimer);
  const s = useLibrary.getState();
  if (s.loaded) await bridge().library.set(snapshot(s));
}
