// État du lecteur : file, lecture, volume, aléatoire, répétition, radio automatique.

import { create } from 'zustand';
import type { RepeatMode, Track } from '../../shared/types';
import { bridge, ytm } from '../lib/api';
import { artistNames } from '../lib/format';
import * as Q from '../lib/queue';
import { STATE, yt } from '../lib/ytplayer';
import { getLang, getT } from '../i18n';
import { useLibrary } from './library';
import { toast } from './ui';

export interface PlayContext {
  label: string; // « Album · Discovery », « Radio · Get Lucky »…
  link?: string; // route à ouvrir depuis le lecteur
}

interface PlayerState extends Q.QueueState {
  /** l'utilisateur veut que ça joue (même si le lecteur charge encore) */
  want: boolean;
  isPlaying: boolean;
  buffering: boolean;
  position: number;
  duration: number;
  volume: number;
  muted: boolean;
  /** vitesse de lecture */
  rate: number;
  context: PlayContext | null;
  /** titres déjà essayés pour remplacer une vidéo non intégrable */
  attempts: Record<string, number>;
  /** YouTube exige une connexion (vérification anti-robot) */
  loginRequired: boolean;
  radioLoading: boolean;

  current(): Track | undefined;
  playTracks(tracks: Track[], start?: number, opts?: { shuffle?: boolean; context?: PlayContext }): void;
  playRadio(t: Track): Promise<void>;
  playPlaylistId(playlistId: string, context?: PlayContext, shuffle?: boolean, videoId?: string): Promise<void>;
  playNext(tracks: Track[]): void;
  addToQueue(tracks: Track[]): void;
  removeFromQueue(i: number): void;
  moveInQueue(from: number, to: number): void;
  clearUpcoming(): void;
  jumpTo(i: number): void;
  next(auto?: boolean): Promise<void>;
  prev(): void;
  toggle(): void;
  seek(sec: number): void;
  setVolume(v: number): void;
  toggleMute(): void;
  setRate(r: number): void;
  toggleShuffle(): void;
  cycleRepeat(): void;

  // évènements du lecteur YouTube
  handleState(state: number): void;
  handleError(code: number): Promise<void>;
  tick(): void;
  restore(): void;
  /** compte YouTube changé : recrée le lecteur et reprend le titre */
  accountChanged(): Promise<void>;
}

const REPEAT_ORDER: RepeatMode[] = ['off', 'all', 'one'];
/** vitesses proposées */
export const RATES = [0.75, 1, 1.25, 1.5];
const validRate = (r: unknown) => (typeof r === 'number' && r >= 0.25 && r <= 2 ? r : 1);
/** un titre compte comme écouté après 30 s (ou la moitié d'un titre plus court) */
const PLAY_COUNT_AFTER = 30;

// Surveillance des blocages : dernière progression, relance déjà tentée,
// dernière commande envoyée (pour distinguer nos pauses de celles du lecteur).
const watch = { progressAt: 0, retried: false, commandAt: 0, counted: false };
const STALL_RETRY_MS = 5000;
const STALL_SKIP_MS = 18000;

export const usePlayer = create<PlayerState>((set, get) => {
  /** Charge le titre courant dans le lecteur YouTube. */
  const loadCurrent = (autoplay = true, start = 0) => {
    const t = get().current();
    if (!t) return;
    set({ position: start, duration: t.duration || 0, buffering: autoplay, want: autoplay, isPlaying: false });
    watch.progressAt = Date.now();
    watch.retried = false;
    watch.commandAt = Date.now();
    // Reprise en cours de titre (redémarrage) : ce n'est pas une nouvelle écoute.
    watch.counted = start > 0;
    yt.load(t.videoId, start, autoplay);
    if (autoplay) useLibrary.getState().addHistory(t);
    if (get().index >= get().queue.length - 2) extendWithRadio();
  };

  /** Lecture automatique : prolonge la file avec une radio du dernier titre. */
  const extendWithRadio = async () => {
    const s = get();
    if (!useLibrary.getState().settings.autoplay || s.radioLoading || s.repeat !== 'off') return;
    const last = s.queue[s.queue.length - 1];
    if (!last) return;
    set({ radioLoading: true });
    try {
      const radio = await ytm.upNext(last.videoId);
      const have = new Set(get().queue.map((t) => t.videoId));
      const fresh = radio.filter((t) => !have.has(t.videoId)).slice(0, 25);
      if (fresh.length) set((st) => Q.append(st, fresh));
    } catch {
      /* hors ligne : on réessaiera au prochain titre */
    } finally {
      set({ radioLoading: false });
    }
  };

  return {
    queue: [],
    index: -1,
    shuffle: false,
    repeat: 'off',
    want: false,
    isPlaying: false,
    buffering: false,
    position: 0,
    duration: 0,
    volume: 0.8,
    muted: false,
    rate: 1,
    context: null,
    attempts: {},
    loginRequired: false,
    radioLoading: false,

    current: () => get().queue[get().index],

    playTracks(tracks, start = 0, opts = {}) {
      if (!tracks.length) return;
      let state: Q.QueueState = { queue: tracks.slice(), index: Math.max(0, Math.min(start, tracks.length - 1)), shuffle: false, repeat: get().repeat };
      if (opts.shuffle) {
        // Aléatoire depuis le bouton : on part d'un titre au hasard
        state.index = Math.floor(Math.random() * tracks.length);
        state = Q.toggleShuffle(state);
      } else if (get().shuffle) {
        state = Q.toggleShuffle(state);
      }
      set({ ...state, context: opts.context || null, attempts: {} });
      loadCurrent(true);
    },

    async playRadio(t) {
      get().playTracks([t], 0, { context: { label: getT().context.radio(t.title) } });
      try {
        const radio = await ytm.upNext(t.videoId);
        // On garde le titre lancé en premier, puis la radio
        const rest = radio.filter((x) => x.videoId !== t.videoId);
        if (get().current()?.videoId === t.videoId) set((s) => Q.append(Q.clearUpcoming(s), rest));
      } catch (e) {
        toast(getT().player.radioUnavailable((e as Error).message), 'error');
      }
    },

    async playPlaylistId(playlistId, context, shuffle, videoId) {
      try {
        const tracks = await ytm.upNext(videoId, playlistId);
        if (!tracks.length) throw new Error(getT().player.emptyList);
        get().playTracks(tracks, 0, { context, shuffle });
      } catch (e) {
        toast(getT().player.playFailed((e as Error).message), 'error');
      }
    },

    playNext(tracks) {
      const wasEmpty = get().index < 0;
      set((s) => Q.insertNext(s, tracks));
      if (wasEmpty) loadCurrent(true);
      toast(tracks.length > 1 ? getT().player.playNextMany(tracks.length) : getT().player.playNextOne(tracks[0].title));
    },

    addToQueue(tracks) {
      const wasEmpty = get().index < 0;
      set((s) => Q.append(s, tracks));
      if (wasEmpty) loadCurrent(true);
      toast(tracks.length > 1 ? getT().player.queuedMany(tracks.length) : getT().player.queuedOne(tracks[0].title));
    },

    removeFromQueue(i) {
      const s = get();
      const removingCurrent = i === s.index;
      set(Q.removeAt(s, i));
      if (removingCurrent) {
        if (get().current()) loadCurrent(s.isPlaying);
        else {
          yt.stop();
          set({ isPlaying: false, index: -1 });
        }
      }
    },

    moveInQueue: (from, to) => set((s) => Q.move(s, from, to)),
    clearUpcoming: () => set((s) => Q.clearUpcoming(s)),

    jumpTo(i) {
      if (i < 0 || i >= get().queue.length) return;
      set({ index: i });
      loadCurrent(true);
    },

    async next(auto = false) {
      const s = get();
      let i = Q.nextIndex(s, auto);
      if (i === -1 && useLibrary.getState().settings.autoplay && s.queue.length) {
        await extendWithRadio();
        i = Q.nextIndex(get(), auto);
      }
      if (i === -1) {
        set({ isPlaying: false, want: false, position: 0 });
        watch.commandAt = Date.now();
        yt.pause();
        yt.seek(0);
        return;
      }
      if (auto && i === s.index) {
        // Répétition du titre : une nouvelle écoute
        watch.counted = false;
        yt.seek(0);
        yt.play();
        return;
      }
      set({ index: i });
      loadCurrent(true);
    },

    prev() {
      const s = get();
      // Au-delà de 3 s, « précédent » revient au début du titre
      if (yt.time() > 3 || (s.index <= 0 && s.repeat !== 'all')) {
        yt.seek(0);
        set({ position: 0 });
        return;
      }
      set({ index: Q.prevIndex(s) });
      loadCurrent(true);
    },

    toggle() {
      const s = get();
      if (!s.current() || !yt.isReady()) return;
      watch.commandAt = Date.now();
      if (s.want || s.isPlaying) {
        // La pause est immédiate côté interface, même si le lecteur chargeait encore.
        set({ want: false, isPlaying: false, buffering: false });
        yt.pause();
      } else {
        if (s.loginRequired) {
          // Après un blocage, le lecteur ne repart qu'en rechargeant la vidéo.
          loadCurrent(true, s.position);
          return;
        }
        // Après une restauration, le titre est seulement « préparé »
        set({ want: true });
        watch.progressAt = Date.now();
        watch.retried = false;
        yt.play();
      }
    },

    seek(sec) {
      const d = get().duration;
      const to = Math.max(0, d ? Math.min(sec, d - 0.5) : sec);
      yt.seek(to);
      watch.progressAt = Date.now();
      watch.retried = false;
      set({ position: to });
    },

    setVolume(v) {
      const volume = Math.max(0, Math.min(1, v));
      set({ volume, muted: volume === 0 ? get().muted : false });
      yt.setVolume(volume, get().muted);
      useLibrary.getState().updateSettings({ volume });
    },

    toggleMute() {
      const muted = !get().muted;
      set({ muted });
      yt.setVolume(get().volume, muted);
    },

    setRate(r) {
      const rate = validRate(r);
      set({ rate });
      yt.setRate(rate);
      useLibrary.getState().updateSettings({ playbackRate: rate });
    },

    toggleShuffle() {
      set((s) => Q.toggleShuffle(s));
    },

    cycleRepeat() {
      set((s) => ({ repeat: REPEAT_ORDER[(REPEAT_ORDER.indexOf(s.repeat) + 1) % 3] }));
    },

    handleState(state) {
      const t = get().current();
      const loaded = yt.videoId();
      console.debug('[yt] état', state, t?.videoId, loaded);
      if (state === STATE.PLAYING) {
        watch.progressAt = Date.now();
        yt.applyRate();
        set({ isPlaying: true, want: true, buffering: false, loginRequired: false, duration: yt.duration() || get().duration });
      } else if (state === STATE.PAUSED) {
        // Pause qui ne vient pas de nous (clic dans la vidéo) : on la respecte.
        const ours = Date.now() - watch.commandAt < 1500;
        set({ isPlaying: false, buffering: false, ...(ours ? {} : { want: false }) });
      } else if (state === STATE.BUFFERING) set({ buffering: true });
      else if (state === STATE.CUED) set({ isPlaying: false, buffering: false });
      else if (state === STATE.ENDED) {
        // Fin d'une vidéo précédente qui arrive en retard : on l'ignore.
        if (t && loaded && loaded !== t.videoId) return;
        set({ isPlaying: false });
        get().next(true);
      }
    },

    async handleError(code) {
      const t = get().current();
      const loaded = yt.videoId();
      console.debug('[yt] erreur', code, t?.videoId, loaded);
      if (!t) return;
      // Erreur d'une vidéo qu'on a déjà quittée : rien à faire.
      if (loaded && loaded !== t.videoId) return;
      // Vérification anti-robot : tous les titres échoueraient. On s'arrête, car
      // enchaîner les essais ne ferait que prolonger le blocage.
      if ((code === 101 || code === 150) && (await bridge().youtube.loginRequired())) {
        if (get().current() !== t) return;
        watch.commandAt = Date.now();
        set({ want: false, isPlaying: false, buffering: false, loginRequired: true });
        toast(getT().player.loginRequired, 'error');
        return;
      }
      if (get().current() !== t) return;
      const tries = get().attempts[t.videoId] || 0;
      // Vidéo non intégrable : on cherche une autre version du même titre.
      if ((code === 101 || code === 150 || code === 5 || code === 100) && tries < 2) {
        set((s) => ({ attempts: { ...s.attempts, [t.videoId]: tries + 1 } }));
        try {
          const q = `${t.title} ${t.artists[0]?.name || ''}`.trim();
          const res = await ytm.search(q, tries === 0 ? 'songs' : 'videos');
          const pool = tries === 0 ? res.songs : res.videos;
          const tried = new Set(Object.keys(get().attempts));
          const alt = pool.find((i) => i.track && !tried.has(i.id) && i.id !== t.videoId);
          if (alt?.track && get().current() === t) {
            const replacement: Track = { ...t, videoId: alt.track.videoId, duration: alt.track.duration || t.duration };
            set((s) => ({
              queue: s.queue.map((x, k) => (k === s.index ? replacement : x)),
              attempts: { ...s.attempts, [replacement.videoId]: tries + 1 },
            }));
            loadCurrent(true);
            return;
          }
        } catch {
          /* on passe au suivant */
        }
      }
      toast(getT().player.trackError(t.title, getT().ytErrors[code] || getT().player.errorCode(code)), 'error');
      if (get().index < get().queue.length - 1 || useLibrary.getState().settings.autoplay) get().next(false);
      else set({ isPlaying: false, buffering: false });
    },

    tick() {
      if (!yt.isReady() || !get().current()) return;
      const position = yt.time();
      const duration = yt.duration() || get().duration;
      const now = Date.now();
      if (Math.abs(position - get().position) > 0.2 || duration !== get().duration) {
        if (position > get().position) watch.progressAt = now;
        set({ position, duration });
      }
      // Nombre d'écoutes (playlists intelligentes)
      const s0 = get();
      if (!watch.counted && s0.isPlaying && duration > 0 && position >= Math.min(PLAY_COUNT_AFTER, duration / 2)) {
        watch.counted = true;
        useLibrary.getState().countPlay(get().current()!);
      }
      // Chien de garde : on veut jouer mais rien n'avance (chargement bloqué).
      const s = get();
      const st = yt.state();
      if (s.want && st !== STATE.PLAYING && st !== STATE.PAUSED && st !== STATE.ENDED) {
        const stalled = now - watch.progressAt;
        // Le lecteur YouTube reste parfois « en chargement » dans les dernières
        // secondes au lieu de signaler la fin : on considère le titre terminé.
        if (duration && position >= duration - 5 && stalled > 2500) {
          watch.progressAt = now;
          console.debug('[yt] fin de titre bloquée, on enchaîne', s.current()?.videoId);
          get().next(true);
          return;
        }
        if (stalled > STALL_SKIP_MS) {
          watch.progressAt = now;
          console.debug('[yt] bloqué, titre suivant', s.current()?.videoId);
          toast(getT().player.trackStuck(s.current()?.title || ''), 'error');
          get().next(false);
        } else if (stalled > STALL_RETRY_MS && !watch.retried) {
          // Chargement figé (souvent après un saut) : on recharge la vidéo
          // directement à la position voulue.
          watch.retried = true;
          watch.commandAt = now;
          const at = Math.max(0, s.position);
          console.debug('[yt] bloqué, rechargement à', at, s.current()?.videoId);
          yt.load(s.current()!.videoId, at, true);
        }
      }
    },

    async accountChanged() {
      const s = get();
      const autoplay = s.want || s.loginRequired;
      const position = s.position;
      set({ loginRequired: false, attempts: {} });
      await yt.remount(() => loadCurrent(autoplay, position));
    },

    restore() {
      const lib = useLibrary.getState();
      const p = lib.player;
      const rate = validRate(lib.settings.playbackRate);
      set({ volume: lib.settings.volume, rate });
      yt.setVolume(lib.settings.volume, false);
      yt.setRate(rate);
      if (p && p.queue.length && p.index >= 0 && p.index < p.queue.length) {
        set({ queue: p.queue, index: p.index, shuffle: p.shuffle, repeat: p.repeat, originalQueue: p.originalQueue });
        loadCurrent(false, Math.max(0, p.position - 2));
      }
    },
  };
});

// Sauvegarde de la file et de la position (pour reprendre au redémarrage).
let lastSave = 0;
usePlayer.subscribe((s, prev) => {
  const changed = s.queue !== prev.queue || s.index !== prev.index || s.shuffle !== prev.shuffle || s.repeat !== prev.repeat;
  const now = Date.now();
  if (!changed && now - lastSave < 5000) return;
  if (!useLibrary.getState().loaded) return;
  lastSave = now;
  useLibrary.getState().savePlayer({
    queue: s.queue.slice(0, 500),
    index: s.index,
    position: s.position,
    shuffle: s.shuffle,
    repeat: s.repeat,
    originalQueue: s.originalQueue?.slice(0, 500),
  });
});

// État envoyé au processus principal (Discord, zone de notification, barre des
// tâches, mini-lecteur) et titre de la fenêtre. Tout changement de titre ou de
// lecture part tout de suite ; la position, au plus une fois par seconde.
let lastSent = 0;
usePlayer.subscribe((s, prev) => {
  const t = s.queue[s.index];
  const pt = prev.queue[prev.index];
  const changed = t !== pt || s.isPlaying !== prev.isPlaying || s.want !== prev.want || s.duration !== prev.duration;
  if (t !== pt) document.title = t ? `${t.title} · ${artistNames(t.artists)}` : 'OpenSound';
  const now = Date.now();
  if (!changed && (s.position === prev.position || now - lastSent < 1000)) return;
  lastSent = now;
  bridge()?.player.sendState({ track: t || null, playing: s.isPlaying, want: s.want, position: s.position, duration: s.duration, lang: getLang() });
});
