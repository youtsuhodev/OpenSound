// Pont sécurisé entre l'interface et le processus principal.
import { contextBridge, ipcRenderer } from 'electron';
import type { LibraryData, SearchFilter, Track, UpdateStatus } from '../shared/types';

const api = {
  ytm: {
    search: (q: string, filter: SearchFilter = 'all') => ipcRenderer.invoke('ytm:search', q, filter),
    suggestions: (q: string) => ipcRenderer.invoke('ytm:suggestions', q),
    home: () => ipcRenderer.invoke('ytm:home'),
    album: (id: string) => ipcRenderer.invoke('ytm:album', id),
    artist: (id: string) => ipcRenderer.invoke('ytm:artist', id),
    playlist: (id: string) => ipcRenderer.invoke('ytm:playlist', id),
    shelf: (id: string, params?: string) => ipcRenderer.invoke('ytm:shelf', id, params),
    upNext: (videoId?: string, playlistId?: string) => ipcRenderer.invoke('ytm:upNext', videoId, playlistId),
  },
  lyrics: (t: Track) => ipcRenderer.invoke('lyrics:get', t),
  library: {
    get: (): Promise<LibraryData> => ipcRenderer.invoke('library:get'),
    set: (d: LibraryData) => ipcRenderer.invoke('library:set', d),
    export: () => ipcRenderer.invoke('library:export'),
    import: () => ipcRenderer.invoke('library:import'),
  },
  discord: (t: Track | null, playing: boolean, position: number) => ipcRenderer.send('discord:update', t, playing, position),
  app: {
    info: () => ipcRenderer.invoke('app:info'),
    openExternal: (url: string) => ipcRenderer.invoke('app:openExternal', url),
    openDataFolder: () => ipcRenderer.invoke('app:openDataFolder'),
    contributors: () => ipcRenderer.invoke('app:contributors'),
  },
  update: {
    get: (): Promise<UpdateStatus> => ipcRenderer.invoke('update:get'),
    check: (): Promise<UpdateStatus> => ipcRenderer.invoke('update:check'),
    install: () => ipcRenderer.invoke('update:install'),
    onStatus: (cb: (s: UpdateStatus) => void) => {
      const h = (_: unknown, s: UpdateStatus) => cb(s);
      ipcRenderer.on('update:status', h);
      return () => ipcRenderer.removeListener('update:status', h);
    },
  },
  onMediaKey: (cb: (key: string) => void) => {
    const h = (_: unknown, k: string) => cb(k);
    ipcRenderer.on('media-key', h);
    return () => ipcRenderer.removeListener('media-key', h);
  },
};

export type OpenSoundApi = typeof api;
contextBridge.exposeInMainWorld('api', api);
