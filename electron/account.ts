// Connexion à YouTube : fenêtre de connexion Google qui partage la session du
// lecteur intégré. Le navigateur habituel ne convient pas : ses cookies ne sont
// pas visibles d'OpenSound. L'app ne lit ni l'identifiant ni le mot de passe.

import { BrowserWindow, session, shell, type WebContents } from 'electron';

const LOGIN_URL = `https://accounts.google.com/ServiceLogin?service=youtube&continue=${encodeURIComponent('https://www.youtube.com/signin?action_handle_signin=true')}`;

/** Lien « Se connecter » du lecteur intégré. */
export function isYouTubeLogin(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === 'accounts.google.com' && /^\/(v\d+\/signin|ServiceLogin|signin)/i.test(u.pathname);
  } catch {
    return false;
  }
}

const isYouTube = (url: string) => {
  try {
    return /(^|\.)youtube\.com$/.test(new URL(url).hostname);
  } catch {
    return false;
  }
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class YouTubeAccount {
  private loginWin: BrowserWindow | null = null;

  constructor(
    private parent: () => BrowserWindow | null,
    private onChange: (signedIn: boolean) => void,
  ) {}

  async signedIn(): Promise<boolean> {
    const cookies = await session.defaultSession.cookies.get({ domain: 'youtube.com', name: 'LOGIN_INFO' });
    return cookies.length > 0;
  }

  open() {
    if (this.loginWin) {
      this.loginWin.focus();
      return;
    }
    // Sans preload : la page de Google n'a aucun accès à l'app.
    const w = new BrowserWindow({
      width: 520,
      height: 720,
      parent: this.parent() ?? undefined,
      autoHideMenuBar: true,
      title: 'YouTube',
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    this.loginWin = w;
    w.on('closed', () => (this.loginWin = null));
    w.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    w.webContents.on('did-navigate', async (_e, url) => {
      if (!isYouTube(url) || !(await this.signedIn()) || w.isDestroyed()) return;
      await session.defaultSession.cookies.flushStore();
      w.close();
      this.onChange(true);
    });
    // Une redirection interrompt le chargement initial : ce n'est pas une erreur.
    w.loadURL(LOGIN_URL).catch(() => undefined);
  }

  /** L'interface n'utilise aucun cookie : seuls ceux de YouTube et Google sont effacés. */
  async signOut() {
    await session.defaultSession.clearStorageData({ storages: ['cookies'] });
    this.onChange(false);
  }

  /**
   * Vrai si le lecteur demande de se connecter (vérification anti-robot). L'API du
   * lecteur renvoie alors la même erreur 150 que pour une vidéo non intégrable :
   * on cherche donc le lien de connexion, qui ne dépend pas de la langue.
   */
  async loginRequired(wc: WebContents): Promise<boolean> {
    for (let i = 0; i < 4; i++) {
      if (i) await sleep(250);
      if (wc.isDestroyed()) return false;
      for (const frame of wc.mainFrame.framesInSubtree) {
        if (!isYouTube(frame.url)) continue;
        try {
          if (await frame.executeJavaScript(`!!document.querySelector('a[href^="https://accounts.google.com/ServiceLogin"]')?.getClientRects().length`)) return true;
        } catch {
          /* cadre rechargé entre-temps */
        }
      }
    }
    return false;
  }
}
