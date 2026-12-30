// Pont sécurisé entre l'interface et le processus principal.
import { contextBridge, ipcRenderer } from 'electron';
import type { LibraryData, PlayerCommand, NowPlaying, SearchFilter, Settings, Track, UpdateStatus } from '../shared/types';

function listen<T>(channel: string, cb: (v: T) => void) {
  const h = (_: unknown, v: T) => cb(v);
  ipcRenderer.on(channel, h);
  return () => {
    ipcRenderer.removeListener(channel, h);
  };
}

const api = {
  platform: process.platform,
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
  import: {
    spotify: (type: 'playlist' | 'album', id: string) => ipcRenderer.invoke('import:spotify', type, id),
  },
  library: {
    get: (): Promise<LibraryData> => ipcRenderer.invoke('library:get'),
    set: (d: LibraryData) => ipcRenderer.invoke('library:set', d),
    export: () => ipcRenderer.invoke('library:export'),
    import: () => ipcRenderer.invoke('library:import'),
  },
  player: {
    /** fenêtre principale → processus principal */
    sendState: (s: NowPlaying) => ipcRenderer.send('player:state', s),
    onCommand: (cb: (c: PlayerCommand) => void) => listen('player:command', cb),
    /** mini-lecteur → fenêtre principale */
    command: (c: PlayerCommand) => ipcRenderer.send('player:command', c),
    getState: (): Promise<NowPlaying | null> => ipcRenderer.invoke('player:get'),
    onState: (cb: (s: NowPlaying) => void) => listen('player:state', cb),
  },
  youtube: {
    signedIn: (): Promise<boolean> => ipcRenderer.invoke('youtube:signedIn'),
    signIn: () => ipcRenderer.invoke('youtube:signIn'),
    signOut: () => ipcRenderer.invoke('youtube:signOut'),
    /** le lecteur affiche-t-il « Connectez-vous pour confirmer que vous n'êtes pas un robot » ? */
    loginRequired: (): Promise<boolean> => ipcRenderer.invoke('youtube:loginRequired'),
    onAccount: (cb: (signedIn: boolean) => void) => listen('youtube:account', cb),
  },
  window: {
    mini: (action: 'open' | 'close' | 'toggle') => ipcRenderer.send('window:mini', action),
    showMain: () => ipcRenderer.send('window:showMain'),
  },
  onSettingsPatch: (cb: (p: Partial<Settings>) => void) => listen('settings:patch', cb),
  app: {
    info: () => ipcRenderer.invoke('app:info'),
    openExternal: (url: string) => ipcRenderer.invoke('app:openExternal', url),
    openDataFolder: () => ipcRenderer.invoke('app:openDataFolder'),
    copy: (text: string) => ipcRenderer.invoke('app:copy', text),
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
};

export type OpenSoundApi = typeof api;
contextBridge.exposeInMainWorld('api', api);
