// Processus principal Electron : fenêtre, serveur local de l'interface, IPC.

import { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, shell } from 'electron';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { SearchFilter, Track } from '../shared/types';
import { DiscordPresence } from './discord';
import { LibraryStore } from './library';
import { getLyrics } from './lyrics';
import { YTMusic } from './ytmusic';

// Isolation des données pour les tests automatiques.
if (process.env.OPENSOUND_USER_DATA) app.setPath('userData', process.env.OPENSOUND_USER_DATA);

const isDev = process.env.OPENSOUND_DEV === '1';
const RENDERER_DIR = path.join(__dirname, '..', '..', 'dist');
const PREFERRED_PORT = 47821;

// Les touches multimédia sont gérées par nous (globalShortcut), pas par Chromium,
// sinon elles agiraient directement sur le lecteur YouTube intégré.
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let win: BrowserWindow | null = null;
let library: LibraryStore;
const ytm = new YTMusic();
const discord = new DiscordPresence();

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};

/**
 * Sert l'interface compilée en http://localhost : le lecteur YouTube intégré
 * refuse de fonctionner depuis une page file:// (pas d'origine valide).
 */
function serveRenderer(): Promise<string> {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    let file = path.normalize(path.join(RENDERER_DIR, urlPath));
    if (!file.startsWith(RENDERER_DIR)) {
      res.writeHead(403).end();
      return;
    }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(RENDERER_DIR, 'index.html');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => {
    const listen = (port: number) => {
      server.once('error', () => listen(0));
      // L'adresse « localhost » est indispensable : le lecteur YouTube refuse une
      // origine sous forme d'adresse IP (erreur 150 sur la plupart des titres).
      server.listen(port, '127.0.0.1', () => resolve(`http://localhost:${(server.address() as AddressInfo).port}/`));
    };
    listen(PREFERRED_PORT);
  });
}

async function createWindow() {
  win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'OpenSound',
    backgroundColor: '#0f0f12',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  const appUrl = isDev ? 'http://localhost:5173/' : await serveRenderer();
  const appOrigin = new URL(appUrl).origin;

  win.once('ready-to-show', () => win?.show());
  win.on('closed', () => (win = null));
  // Liens externes : navigateur par défaut ; pas de navigation hors de l'app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (new URL(url).origin !== appOrigin) {
      e.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    }
  });
  await win.loadURL(appUrl);
}

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
async function wrap<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    const msg = (e as Error)?.message || String(e);
    const offline = /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN/i.test(msg);
    return { ok: false, error: offline ? 'Pas de connexion à Internet' : msg };
  }
}

function setupIpc() {
  ipcMain.handle('ytm:search', (_e, q: string, filter: SearchFilter) => wrap(() => ytm.search(String(q), filter)));
  ipcMain.handle('ytm:suggestions', (_e, q: string) => wrap(() => ytm.suggestions(String(q))));
  ipcMain.handle('ytm:home', () => wrap(() => ytm.home()));
  ipcMain.handle('ytm:album', (_e, id: string) => wrap(() => ytm.album(String(id))));
  ipcMain.handle('ytm:artist', (_e, id: string) => wrap(() => ytm.artist(String(id))));
  ipcMain.handle('ytm:playlist', (_e, id: string) => wrap(() => ytm.playlist(String(id))));
  ipcMain.handle('ytm:shelf', (_e, id: string, params?: string) => wrap(() => ytm.browseShelf(String(id), params)));
  ipcMain.handle('ytm:upNext', (_e, videoId?: string, playlistId?: string) => wrap(() => ytm.upNext(videoId, playlistId)));
  ipcMain.handle('lyrics:get', (_e, t: Track) =>
    wrap(() => getLyrics(t.title, t.artists?.[0]?.name || '', t.duration, t.album?.name)),
  );

  ipcMain.handle('library:get', () => library.get());
  ipcMain.handle('library:set', (_e, data: unknown) => {
    library.set(data);
    const s = library.get().settings;
    ytm.setLocale(s.language, s.region);
    discord.setEnabled(s.discordRpc);
    return true;
  });
  ipcMain.handle('library:export', async () => {
    const r = await dialog.showSaveDialog(win!, {
      title: 'Exporter ma bibliothèque',
      defaultPath: `opensound-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'Sauvegarde OpenSound', extensions: ['json'] }],
    });
    if (r.canceled || !r.filePath) return { ok: false, error: 'annulé' };
    return wrap(async () => (library.exportTo(r.filePath!), r.filePath!));
  });
  ipcMain.handle('library:import', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Importer une sauvegarde',
      filters: [{ name: 'Sauvegarde OpenSound', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (r.canceled || !r.filePaths[0]) return { ok: false, error: 'annulé' };
    return wrap(async () => library.importFrom(r.filePaths[0]));
  });

  ipcMain.on('discord:update', (_e, track: Track | null, playing: boolean, position: number) =>
    discord.update(track, playing, position),
  );
  ipcMain.handle('app:info', () => ({ version: app.getVersion(), dataPath: app.getPath('userData'), electron: process.versions.electron }));
  ipcMain.handle('app:openExternal', (_e, url: string) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
  });
  ipcMain.handle('app:openDataFolder', () => shell.openPath(app.getPath('userData')));
}

function registerMediaKeys() {
  const send = (k: string) => win?.webContents.send('media-key', k);
  const keys: [string, string][] = [
    ['MediaPlayPause', 'playpause'],
    ['MediaNextTrack', 'next'],
    ['MediaPreviousTrack', 'prev'],
    ['MediaStop', 'stop'],
  ];
  for (const [acc, k] of keys) {
    try {
      globalShortcut.register(acc, () => send(k));
    } catch {
      /* déjà pris par une autre app */
    }
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    library = new LibraryStore(app.getPath('userData'));
    const s = library.get().settings;
    ytm.setLocale(s.language, s.region);
    discord.setEnabled(s.discordRpc);
    setupIpc();
    registerMediaKeys();
    await createWindow();
  });

  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    library?.flush();
    discord.destroy();
  });
}
