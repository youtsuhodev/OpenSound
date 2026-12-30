// Pilotage du lecteur YouTube officiel (IFrame Player API).
// https://developers.google.com/youtube/iframe_api_reference

import { getT } from '../i18n';

interface YTPlayer {
  loadVideoById(o: { videoId: string; startSeconds?: number }): void;
  cueVideoById(o: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(s: number, allowSeekAhead: boolean): void;
  setVolume(v: number): void;
  setPlaybackRate(r: number): void;
  getPlaybackRate(): number;
  mute(): void;
  unMute(): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getVideoLoadedFraction(): number;
  getVideoData?(): { video_id?: string };
  destroy(): void;
}

declare global {
  interface Window {
    YT?: { Player: new (el: HTMLElement | string, opts: unknown) => YTPlayer; PlayerState: Record<string, number> };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export const STATE = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } as const;


export interface PlayerEvents {
  onState(state: number): void;
  onError(code: number): void;
  onReady(): void;
}

let apiPromise: Promise<void> | null = null;
function loadApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve();
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => {
        apiPromise = null;
        reject(new Error(getT().ytLoadFailed));
      };
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

/** Façade autour du lecteur : file d'appels tant qu'il n'est pas prêt. */
export class YouTubeController {
  private player: YTPlayer | null = null;
  private ready = false;
  private pending: (() => void)[] = [];
  private volume = 80;
  private muted = false;
  private rate = 1;
  private host: HTMLElement | null = null;
  private events: PlayerEvents | null = null;

  async mount(el: HTMLElement, events: PlayerEvents) {
    this.host = el;
    this.events = events;
    await loadApi();
    const target = document.createElement('div');
    el.appendChild(target);
    this.player = new window.YT!.Player(target, {
      width: '100%',
      height: '100%',
      playerVars: {
        autoplay: 0,
        controls: 0,
        disablekb: 1,
        fs: 0,
        rel: 0,
        playsinline: 1,
        iv_load_policy: 3,
        origin: location.origin,
      },
      events: {
        onReady: () => {
          this.ready = true;
          this.player!.setVolume(this.volume);
          if (this.silent()) this.player!.mute();
          this.applyRate();
          this.pending.splice(0).forEach((f) => f());
          events.onReady();
        },
        onStateChange: (e: { data: number }) => events.onState(e.data),
        onError: (e: { data: number }) => events.onError(e.data),
      },
    });
  }

  /** Recrée le lecteur : une vidéo déjà ouverte ignore un changement de compte. */
  async remount(onReady: () => void) {
    if (!this.host || !this.events || !this.player) return;
    this.ready = false;
    this.pending = [];
    this.player.destroy();
    this.player = null;
    this.host.replaceChildren();
    const events = this.events;
    await this.mount(this.host, { ...events, onReady });
    this.events = events;
  }

  private run(f: (p: YTPlayer) => void) {
    if (this.ready && this.player) f(this.player);
    else this.pending.push(() => f(this.player!));
  }

  load(videoId: string, start = 0, autoplay = true) {
    this.run((p) => (autoplay ? p.loadVideoById({ videoId, startSeconds: start }) : p.cueVideoById({ videoId, startSeconds: start })));
  }
  play() {
    this.run((p) => p.playVideo());
  }
  pause() {
    this.run((p) => p.pauseVideo());
  }
  stop() {
    this.run((p) => p.stopVideo());
  }
  seek(sec: number) {
    this.run((p) => p.seekTo(sec, true));
  }
  setVolume(v: number, muted: boolean) {
    this.volume = Math.round(Math.max(0, Math.min(1, v)) * 100);
    this.muted = muted;
    this.run((p) => {
      p.setVolume(this.volume);
      if (this.silent()) p.mute();
      else p.unMute();
    });
  }
  /** Vitesse de lecture ; gardée d'un titre à l'autre. */
  setRate(r: number) {
    this.rate = r;
    this.run(() => this.applyRate());
  }
  /** Réapplique la vitesse (le lecteur peut la remettre à 1 en changeant de vidéo). */
  applyRate() {
    if (!this.ready || !this.player) return;
    try {
      if (this.player.getPlaybackRate() !== this.rate) this.player.setPlaybackRate(this.rate);
    } catch {
      /* lecteur pas encore prêt pour cette vidéo */
    }
  }
  /** Le lecteur YouTube garde un filet de son à setVolume(0) : on coupe alors vraiment. */
  private silent() {
    return this.muted || this.volume === 0;
  }
  time(): number {
    return this.ready && this.player ? this.player.getCurrentTime() || 0 : 0;
  }
  duration(): number {
    return this.ready && this.player ? this.player.getDuration() || 0 : 0;
  }
  loaded(): number {
    return this.ready && this.player ? this.player.getVideoLoadedFraction() || 0 : 0;
  }
  isReady() {
    return this.ready;
  }
  state(): number {
    return this.ready && this.player ? this.player.getPlayerState() : STATE.UNSTARTED;
  }
  /** Identifiant de la vidéo réellement chargée dans le lecteur (si connu). */
  videoId(): string | undefined {
    try {
      return this.player?.getVideoData?.()?.video_id || undefined;
    } catch {
      return undefined;
    }
  }
}

export const yt = new YouTubeController();
