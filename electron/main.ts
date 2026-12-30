// Processus principal Electron : fenêtre, serveur local de l'interface, IPC.

import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, net, powerMonitor, shell } from 'electron';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import { REPO, type Contributor } from '../shared/project';
import type { PlayerCommand, NowPlaying, SearchFilter, Track } from '../shared/types';
import { isYouTubeLogin, YouTubeAccount } from './account';
import { PlayerControls } from './controls';
import { DiscordPresence } from './discord';
import { LibraryStore } from './library';
import { Updater } from './updater';
import { getLyrics } from './lyrics';
import { fetchSpotify } from './spotify';
import { YTMusic } from './ytmusic';

// Isolation des données pour les tests automatiques.
if (process.env.OPENSOUND_USER_DATA) app.setPath('userData', process.env.OPENSOUND_USER_DATA);
else if (!app.isPackaged) useDevDataFolder();

/**
 * Lancée depuis les sources (npm start), l'app utilise « OpenSound-dev » au lieu du
 * dossier de la version installée : les deux peuvent tourner en même temps, et le
 * développement ne touche pas à la vraie bibliothèque. Au premier lancement, la
 * bibliothèque de la version installée y est copiée.
 */
function useDevDataFolder() {
  const installed = app.getPath('userData');
  const dev = `${installed}-dev`;
  if (!fs.existsSync(dev)) {
    fs.mkdirSync(dev, { recursive: true });
    for (const f of ['library.json', 'library.json.bak']) {
      const src = path.join(installed, f);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dev, f));
    }
  }
  app.setPath('userData', dev);
}

const isDev = process.env.OPENSOUND_DEV === '1';
const RENDERER_DIR = path.join(__dirname, '..', '..', 'dist');
const PREFERRED_PORT = 47821;
/** hauteur de la barre de titre, en px (h-9 dans TitleBar.tsx) */
const TITLE_BAR_HEIGHT = 36;

// Touches multimédia, panneau média du système et casques Bluetooth passent par
// navigator.mediaSession (src/lib/mediaSession.ts). Ne pas capter les touches
// avec globalShortcut : Chromium désactive alors l'intégration au système.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let win: BrowserWindow | null = null;
let library: LibraryStore;
let updater: Updater;
let controls: PlayerControls;
/** adresse de l'interface (serveur local ou serveur de dev) */
let appUrl = '';
/** vrai quand l'app quitte pour de bon : la fermeture de la fenêtre n'est plus interceptée */
let quitting = false;
const ytm = new YTMusic();
const account = new YouTubeAccount(
  () => win,
  (signedIn) => win?.webContents.send('youtube:account', signedIn),
);
const discord = new DiscordPresence(() => mainText().discordDownload);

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
    // Barre de titre de l'app (src/components/TitleBar.tsx) ; les boutons de la
    // fenêtre restent ceux du système, aux couleurs de l'app.
    titleBarStyle: 'hidden',
    ...(process.platform === 'darwin'
      ? { titleBarOverlay: true, trafficLightPosition: { x: 12, y: 11 } }
      : { titleBarOverlay: { color: '#0f0f12', symbolColor: '#a0a0ad', height: TITLE_BAR_HEIGHT } }),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  appUrl = isDev ? 'http://localhost:5173/' : await serveRenderer();
  const appOrigin = new URL(appUrl).origin;

  win.once('ready-to-show', () => win?.show());
  // Fermer la fenêtre la cache seulement : la musique continue, l'icône de la
  // zone de notification permet de la rouvrir ou de quitter.
  win.on('close', (e) => {
    const s = library.get().settings;
    if (quitting || !s.closeToTray || !controls.hasTray) return;
    e.preventDefault();
    win?.hide();
    if (!s.trayHintShown) {
      controls.showTrayHint();
      win?.webContents.send('settings:patch', { trayHintShown: true });
    }
  });
  // Windows efface les boutons de l'aperçu quand la fenêtre est cachée.
  win.on('show', () => controls.refreshThumbar());
  win.on('closed', () => {
    win = null;
    // Sans la fenêtre principale (et son lecteur), le mini-lecteur ne sert plus à rien.
    app.quit();
  });
  // Liens externes : navigateur par défaut ; pas de navigation hors de l'app.
  // Exception : la connexion à YouTube, qui doit se faire dans la session de l'app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isYouTubeLogin(url)) account.open();
    else if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-frame-navigate', (e) => {
    if (e.isMainFrame || !isYouTubeLogin(e.url)) return;
    // Google refuse de s'afficher dans un cadre.
    e.preventDefault();
    account.open();
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (isYouTubeLogin(url)) {
      e.preventDefault();
      account.open();
    } else if (new URL(url).origin !== appOrigin) {
      e.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    }
  });
  await win.loadURL(appUrl);
}

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

// Textes affichés par le processus principal, dans la langue de l'interface.
const MAIN_TEXT = {
  fr: {
    offline: 'Pas de connexion à Internet',
    exportTitle: 'Exporter ma bibliothèque',
    importTitle: 'Importer une sauvegarde',
    backupFilter: 'Sauvegarde OpenSound',
    backupFile: 'opensound-sauvegarde',
    discordDownload: 'Télécharger OpenSound',
    play: 'Lecture',
    pause: 'Pause',
    next: 'Suivant',
    prev: 'Précédent',
    show: 'Afficher OpenSound',
    mini: 'Mini-lecteur',
    quit: 'Quitter OpenSound',
    noTrack: 'Aucun titre en cours',
    trayHint: "La musique continue. Pour quitter, faites un clic droit sur l'icône d'OpenSound.",
  },
  en: {
    offline: 'No internet connection',
    exportTitle: 'Export my library',
    importTitle: 'Import a backup',
    backupFilter: 'OpenSound backup',
    backupFile: 'opensound-backup',
    discordDownload: 'Download OpenSound',
    play: 'Play',
    pause: 'Pause',
    next: 'Next',
    prev: 'Previous',
    show: 'Show OpenSound',
    mini: 'Mini player',
    quit: 'Quit OpenSound',
    noTrack: 'Nothing playing',
    trayHint: 'The music keeps playing. To quit, right-click the OpenSound icon.',
  },
};
function mainText() {
  const pref = library.get().settings.uiLanguage;
  const lang = pref === 'fr' || pref === 'en' ? pref : app.getLocale().toLowerCase().startsWith('fr') ? 'fr' : 'en';
  return MAIN_TEXT[lang];
}
/** Langue et pays des recommandations au premier lancement, d'après le système. */
function systemContentLocale(): { language: string; region: string } {
  const lang = app.getLocale().toLowerCase();
  const country = (app.getLocaleCountryCode() || lang.split('-')[1] || '').toUpperCase();
  if (lang.startsWith('fr')) return { language: 'fr', region: ['FR', 'BE', 'CA'].includes(country) ? country : 'FR' };
  return { language: 'en', region: country === 'GB' ? 'GB' : 'US' };
}

/** Renvoyé quand l'utilisateur ferme une boîte de dialogue sans choisir. */
const CANCELLED = 'cancelled';
async function wrap<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    const msg = (e as Error)?.message || String(e);
    const offline = /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN/i.test(msg);
    return { ok: false, error: offline ? mainText().offline : msg };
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
  ipcMain.handle('import:spotify', (_e, type: 'playlist' | 'album', id: string) => wrap(() => fetchSpotify(type, String(id))));
  ipcMain.handle('lyrics:get', (_e, t: Track) =>
    wrap(() => getLyrics(t.title, t.artists?.[0]?.name || '', t.duration, t.album?.name)),
  );

  ipcMain.handle('library:get', () => library.get());
  ipcMain.handle('library:set', (_e, data: unknown) => {
    library.set(data);
    const s = library.get().settings;
    ytm.setLocale(s.language, s.region);
    discord.setEnabled(s.discordRpc);
    updater.setEnabled(s.checkUpdates);
    controls.setTrayEnabled(s.closeToTray);
    return true;
  });
  ipcMain.handle('library:export', async () => {
    const r = await dialog.showSaveDialog(win!, {
      title: mainText().exportTitle,
      defaultPath: `${mainText().backupFile}-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: mainText().backupFilter, extensions: ['json'] }],
    });
    if (r.canceled || !r.filePath) return { ok: false, error: CANCELLED };
    return wrap(async () => (library.exportTo(r.filePath!), r.filePath!));
  });
  ipcMain.handle('library:import', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: mainText().importTitle,
      filters: [{ name: mainText().backupFilter, extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (r.canceled || !r.filePaths[0]) return { ok: false, error: CANCELLED };
    return wrap(async () => library.importFrom(r.filePaths[0]));
  });

  ipcMain.on('player:state', (_e, s: NowPlaying) => {
    const prev = controls.snapshot;
    controls.update(s);
    if (!prev || prev.track?.videoId !== s.track?.videoId || prev.playing !== s.playing) discord.update(s.track, s.playing, s.position);
  });
  ipcMain.on('player:command', (_e, c: PlayerCommand) => controls.command(c));
  ipcMain.handle('player:get', () => controls.snapshot);
  ipcMain.on('window:mini', (_e, action: 'open' | 'close' | 'toggle') => {
    if (action === 'open') controls.openMini();
    else if (action === 'close') controls.closeMini();
    else controls.toggleMini();
  });
  ipcMain.on('window:showMain', () => showMain());
  ipcMain.handle('youtube:signedIn', () => account.signedIn());
  ipcMain.handle('youtube:signIn', () => account.open());
  ipcMain.handle('youtube:signOut', () => account.signOut());
  ipcMain.handle('youtube:loginRequired', (e) => account.loginRequired(e.sender));
  ipcMain.handle('update:get', () => updater.get());
  ipcMain.handle('update:check', () => updater.check());
  ipcMain.handle('update:install', () => updater.install());
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    dataPath: app.getPath('userData'),
    electron: process.versions.electron,
    os: `${os.type()} ${os.release()} (${process.arch})`,
  }));
  ipcMain.handle('app:contributors', () => loadContributors());
  ipcMain.handle('app:openExternal', (_e, url: string) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
  });
  ipcMain.handle('app:copy', (_e, text: string) => clipboard.writeText(String(text).slice(0, 10_000)));
  ipcMain.handle('app:openDataFolder', () => shell.openPath(app.getPath('userData')));
}

let contributors: Contributor[] | undefined;

/** Contributeurs du dépôt GitHub (comptes de robots exclus), gardés en mémoire après le premier appel réussi. */
async function loadContributors(): Promise<Contributor[]> {
  if (contributors) return contributors;
  try {
    const res = await net.fetch(`https://api.github.com/repos/${REPO}/contributors?per_page=100`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'OpenSound' },
    });
    if (!res.ok) return [];
    const list = (await res.json()) as { login: string; avatar_url: string; html_url: string; contributions: number; type: string }[];
    contributors = list
      .filter((c) => c.type === 'User')
      .map((c) => ({ login: c.login, avatar: c.avatar_url, url: c.html_url, contributions: c.contributions }));
    return contributors;
  } catch {
    return [];
  }
}

/** Affiche la fenêtre principale (cachée dans la zone de notification ou réduite). */
function showMain() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

if (!app.requestSingleInstanceLock()) {
  console.log(`OpenSound est déjà ouvert (${app.getPath('userData')}) : la fenêtre existante passe au premier plan.`);
  app.quit();
} else {
  app.on('second-instance', () => showMain());
  // macOS : clic sur l'icône du Dock quand la fenêtre est cachée.
  app.on('activate', () => showMain());
  app.on('before-quit', () => (quitting = true));

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    library = new LibraryStore(app.getPath('userData'));
    if (library.isNew) {
      const data = library.get();
      library.set({ ...data, settings: { ...data.settings, ...systemContentLocale() } });
    }
    const s = library.get().settings;
    ytm.setLocale(s.language, s.region);
    discord.setEnabled(s.discordRpc);
    updater = new Updater((st) => win?.webContents.send('update:status', st));
    updater.setEnabled(s.checkUpdates);
    controls = new PlayerControls({
      iconsDir: path.join(__dirname, '..', '..', 'resources'),
      preload: path.join(__dirname, 'preload.js'),
      mainWindow: () => win,
      showMain,
      quit: () => app.quit(),
      text: () => mainText(),
      miniUrl: () => new URL('mini.html', appUrl).toString(),
    });
    controls.setTrayEnabled(s.closeToTray);
    // Extinction de Windows : ne pas bloquer la fermeture de la fenêtre.
    powerMonitor.on('shutdown', () => (quitting = true));
    setupIpc();
    await createWindow();
  });

  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => {
    controls?.destroy();
    library?.flush();
    discord.destroy();
  });
}
