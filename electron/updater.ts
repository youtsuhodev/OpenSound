// Vérification des mises à jour à partir des Releases GitHub.
//
// Windows (NSIS) et Linux (AppImage) : téléchargement en arrière-plan avec
// electron-updater, puis installation au redémarrage.
// macOS (application non signée, refusée par Squirrel.Mac) et paquets .deb :
// on vérifie seulement s'il existe une version plus récente et on renvoie
// vers la page de téléchargement.

import { app, net } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { UpdateStatus } from '../shared/types';
import { REPO } from '../shared/project';
import { compareVersions } from '../shared/version';

const RELEASES_URL = `https://github.com/${REPO}/releases/latest`;
const FIRST_CHECK_MS = 10_000;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

/** Première ligne d'une erreur, assez courte pour être affichée. */
const shortError = (e: unknown) => {
  const line = ((e as Error)?.message || String(e)).split('\n')[0].trim();
  return line.length > 140 ? line.slice(0, 139) + '…' : line;
};

export class Updater {
  private status: UpdateStatus;
  private timer?: NodeJS.Timeout;
  private enabled = false;
  /** pendant checkForUpdates : ses erreurs sont gérées par check() */
  private inCheck = false;
  /** Le format d'installation permet-il de se mettre à jour tout seul ? */
  private readonly canInstall = app.isPackaged && (process.platform === 'win32' || (process.platform === 'linux' && !!process.env.APPIMAGE));

  constructor(private readonly emit: (s: UpdateStatus) => void) {
    this.status = { state: 'idle', currentVersion: app.getVersion(), canInstall: this.canInstall, releaseUrl: RELEASES_URL };
    if (!this.canInstall) return;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.logger = null;
    autoUpdater.on('checking-for-update', () => this.set({ state: 'checking' }));
    autoUpdater.on('update-available', (i) => this.set({ state: 'downloading', version: i.version, percent: 0 }));
    autoUpdater.on('update-not-available', () => this.set({ state: 'none', version: undefined }));
    autoUpdater.on('download-progress', (p) => this.set({ state: 'downloading', percent: Math.round(p.percent) }));
    autoUpdater.on('update-downloaded', (i) => this.set({ state: 'ready', version: i.version, percent: 100 }));
    autoUpdater.on('error', (e) => !this.inCheck && this.set({ state: 'error', error: shortError(e) }));
  }

  get(): UpdateStatus {
    return this.status;
  }

  /** Active ou coupe la vérification automatique (au démarrage puis toutes les 6 h). */
  setEnabled(on: boolean) {
    if (on === this.enabled) return;
    this.enabled = on;
    clearTimeout(this.timer);
    if (!on || !app.isPackaged) return;
    const loop = () => {
      void this.check();
      this.timer = setTimeout(loop, CHECK_EVERY_MS);
    };
    this.timer = setTimeout(loop, FIRST_CHECK_MS);
  }

  async check(): Promise<UpdateStatus> {
    if (!app.isPackaged) return this.set({ state: 'none' });
    if (this.status.state === 'downloading' || this.status.state === 'ready') return this.status;
    if (this.canInstall) {
      this.inCheck = true;
      try {
        await autoUpdater.checkForUpdates();
        return this.status;
      } catch {
        // Pas d'infos de mise à jour dans la release (ou réseau) : on regarde
        // au moins la dernière version publiée, pour proposer le téléchargement.
      } finally {
        this.inCheck = false;
      }
    }
    return this.checkLatestRelease();
  }

  /** Compare la dernière Release GitHub à la version installée. */
  private async checkLatestRelease(): Promise<UpdateStatus> {
    this.set({ state: 'checking' });
    try {
      const res = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'OpenSound' },
      });
      if (!res.ok) throw new Error(`GitHub ${res.status}`);
      const rel = (await res.json()) as { tag_name: string; html_url: string };
      const version = rel.tag_name.replace(/^[vV]/, '');
      if (compareVersions(version, app.getVersion()) > 0) return this.set({ state: 'available', version, releaseUrl: rel.html_url });
      return this.set({ state: 'none', version: undefined });
    } catch (e) {
      return this.set({ state: 'error', error: shortError(e) });
    }
  }

  /** Redémarre l'application sur la nouvelle version téléchargée. */
  install() {
    if (this.status.state === 'ready') autoUpdater.quitAndInstall(false, true);
  }

  private set(p: Partial<UpdateStatus>): UpdateStatus {
    this.status = { ...this.status, ...p };
    if (this.status.state !== 'error') delete this.status.error;
    this.emit(this.status);
    return this.status;
  }
}
