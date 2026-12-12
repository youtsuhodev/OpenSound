// Contrôles hors de la fenêtre principale : icône de la zone de notification,
// boutons sous l'aperçu de la barre des tâches (Windows) et mini-lecteur.
// La lecture reste dans la fenêtre principale (lecteur YouTube) : elle envoie son
// état ici, et les commandes lui sont renvoyées.

import { BrowserWindow, Menu, nativeImage, screen, shell, Tray, type NativeImage } from 'electron';
import path from 'node:path';
import type { PlayerCommand, NowPlaying } from '../shared/types';

export interface ControlsText {
  play: string;
  pause: string;
  next: string;
  prev: string;
  show: string;
  mini: string;
  quit: string;
  noTrack: string;
  trayHint: string;
}

interface Options {
  iconsDir: string;
  preload: string;
  mainWindow: () => BrowserWindow | null;
  showMain: () => void;
  quit: () => void;
  text: () => ControlsText;
  /** adresse de la page du mini-lecteur */
  miniUrl: () => string;
}

const MINI_WIDTH = 380;
const MINI_HEIGHT = 128;
const MARGIN = 16;

export class PlayerControls {
  private tray: Tray | null = null;
  private mini: BrowserWindow | null = null;
  private miniPos: { x: number; y: number } | null = null;
  private state: NowPlaying | null = null;
  private icons: Record<'tray' | 'play' | 'pause' | 'next' | 'prev', NativeImage>;
  /** dernière configuration affichée, pour ne pas tout refaire à chaque position */
  private shown = '';

  constructor(private readonly o: Options) {
    const load = (name: string) => nativeImage.createFromPath(path.join(o.iconsDir, `${name}.png`));
    this.icons = { tray: load('tray'), play: load('play'), pause: load('pause'), next: load('next'), prev: load('prev') };
  }

  // ---- état et commandes ----

  get snapshot() {
    return this.state;
  }

  update(s: NowPlaying) {
    this.state = s;
    this.mini?.webContents.send('player:state', s);
    const key = JSON.stringify([s.track?.videoId, s.want, s.lang, !!this.mini]);
    if (key === this.shown) return;
    this.shown = key;
    this.refreshTray();
    this.refreshThumbar();
  }

  command(c: PlayerCommand) {
    this.o.mainWindow()?.webContents.send('player:command', c);
  }

  private trackLabel(max: number) {
    const t = this.state?.track;
    if (!t) return this.o.text().noTrack;
    const label = `${t.title} · ${t.artists.map((a) => a.name).join(', ')}`;
    return label.length > max ? label.slice(0, max - 1) + '…' : label;
  }

  // ---- zone de notification ----

  setTrayEnabled(on: boolean) {
    if (on && !this.tray) {
      this.tray = new Tray(this.icons.tray);
      // Windows et Linux : un clic affiche la fenêtre (le menu reste au clic droit).
      this.tray.on('click', () => this.o.showMain());
      this.shown = '';
      this.refreshTray();
    } else if (!on && this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
  }

  get hasTray() {
    return !!this.tray;
  }

  /** Bulle « OpenSound continue en arrière-plan » (Windows) la première fois que la fenêtre est fermée. */
  showTrayHint() {
    if (process.platform === 'win32') this.tray?.displayBalloon({ title: 'OpenSound', content: this.o.text().trayHint, iconType: 'info' });
  }

  private refreshTray() {
    if (!this.tray) return;
    const tx = this.o.text();
    const has = !!this.state?.track;
    this.tray.setToolTip(has ? this.trackLabel(120) : 'OpenSound');
    this.tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: this.trackLabel(60), enabled: false },
        { type: 'separator' },
        { label: this.state?.want ? tx.pause : tx.play, enabled: has, click: () => this.command({ type: 'toggle' }) },
        { label: tx.next, enabled: has, click: () => this.command({ type: 'next' }) },
        { label: tx.prev, enabled: has, click: () => this.command({ type: 'prev' }) },
        { type: 'separator' },
        { label: tx.show, click: () => this.o.showMain() },
        { label: tx.mini, type: 'checkbox', checked: !!this.mini, click: () => this.toggleMini() },
        { type: 'separator' },
        { label: tx.quit, click: () => this.o.quit() },
      ]),
    );
  }

  // ---- boutons sous l'aperçu de la barre des tâches (Windows) ----

  refreshThumbar() {
    const win = this.o.mainWindow();
    if (process.platform !== 'win32' || !win || win.isDestroyed()) return;
    const tx = this.o.text();
    // Pas de flags quand le bouton est actif : Windows refuse les boutons si on passe ['enabled'].
    const flags: 'disabled'[] | undefined = this.state?.track ? undefined : ['disabled'];
    win.setThumbarButtons([
      { tooltip: tx.prev, icon: this.icons.prev, flags, click: () => this.command({ type: 'prev' }) },
      this.state?.want
        ? { tooltip: tx.pause, icon: this.icons.pause, flags, click: () => this.command({ type: 'toggle' }) }
        : { tooltip: tx.play, icon: this.icons.play, flags, click: () => this.command({ type: 'toggle' }) },
      { tooltip: tx.next, icon: this.icons.next, flags, click: () => this.command({ type: 'next' }) },
    ]);
  }

  // ---- mini-lecteur ----

  get miniOpen() {
    return !!this.mini;
  }

  toggleMini() {
    if (this.mini) this.closeMini();
    else this.openMini();
  }

  closeMini() {
    this.mini?.close();
  }

  openMini() {
    if (this.mini) {
      this.mini.show();
      this.mini.focus();
      return;
    }
    const area = screen.getPrimaryDisplay().workArea;
    const pos = this.miniPos ?? { x: area.x + area.width - MINI_WIDTH - MARGIN, y: area.y + area.height - MINI_HEIGHT - MARGIN };
    const mini = new BrowserWindow({
      ...pos,
      width: MINI_WIDTH,
      height: MINI_HEIGHT,
      frame: false,
      resizable: false,
      maximizable: false,
      fullscreenable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      title: 'OpenSound',
      backgroundColor: '#15151a',
      webPreferences: { preload: this.o.preload, contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    this.mini = mini;
    mini.setAlwaysOnTop(true, 'floating');
    mini.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    mini.webContents.on('will-navigate', (e) => e.preventDefault());
    mini.once('ready-to-show', () => mini.show());
    mini.on('moved', () => {
      const [x, y] = mini.getPosition();
      this.miniPos = { x, y };
    });
    mini.on('closed', () => {
      if (this.mini === mini) this.mini = null;
      this.shown = '';
      if (this.state) this.update(this.state);
    });
    mini.loadURL(this.o.miniUrl());
    this.shown = '';
    if (this.state) this.update(this.state);
  }

  destroy() {
    this.mini?.destroy();
    this.tray?.destroy();
    this.tray = null;
  }
}
