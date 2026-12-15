// Contrôles média du système : panneau média de Windows, Centre de contrôle de
// macOS, widget média de Linux (MPRIS), boutons des casques Bluetooth.
// Chromium relie navigator.mediaSession à ces contrôles.
//
// Le son vient du lecteur YouTube, dans une iframe. Chromium confie les contrôles
// à la frame la plus haute qui contient un lecteur : sans rien faire, ce serait
// l'iframe, avec les infos de la vidéo YouTube (« Artiste - Topic ») et sans
// suivant/précédent. Un son silencieux joué par la page elle-même lui donne la main.

import type { Track } from '../../shared/types';
import { usePlayer } from '../store/player';
import { artistNames, thumb } from './format';

const SEEK_STEP = 10;
// Chromium ignore les sons de moins de 5 s (bruitages) pour les contrôles média.
const SILENCE_SECONDS = 10;
const PAUSE_DELAY_MS = 1000;

/** Fichier WAV silencieux (8 kHz, 8 bits, mono). */
function silentWav(seconds: number): string {
  const rate = 8000;
  const n = seconds * rate;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const str = (o: number, x: string) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true); // taille du bloc fmt
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate, true); // octets par seconde
  v.setUint16(32, 1, true); // octets par échantillon
  v.setUint16(34, 8, true); // bits par échantillon
  str(36, 'data');
  v.setUint32(40, n, true);
  new Uint8Array(buf, 44).fill(128); // 128 = silence en 8 bits
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

function artwork(t: Track): MediaImage[] {
  if (!t.thumbnail) return [];
  return [256, 512].map((size) => ({ src: thumb(t.thumbnail, size)!, sizes: `${size}x${size}` }));
}

let active: Map<MediaSessionAction, MediaSessionActionHandler> | undefined;

/** Déclenche une action comme le ferait le système (pour les tests automatiques). */
export function runMediaAction(action: MediaSessionAction, details: Partial<MediaSessionActionDetails> = {}) {
  active?.get(action)?.({ action, ...details } as MediaSessionActionDetails);
}

/** Branche les contrôles média ; renvoie la fonction de nettoyage. */
export function startMediaSession(): () => void {
  const ms = navigator.mediaSession;
  if (!ms) return () => {};
  const p = () => usePlayer.getState();
  const silence = new Audio(silentWav(SILENCE_SECONDS));
  silence.loop = true;

  const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
    ['play', () => !p().want && p().toggle()],
    ['pause', () => (p().want || p().isPlaying) && p().toggle()],
    ['stop', () => (p().want || p().isPlaying) && p().toggle()],
    ['nexttrack', () => p().next(false)],
    ['previoustrack', () => p().prev()],
    ['seekto', (d) => d.seekTime != null && p().seek(d.seekTime)],
    ['seekforward', (d) => p().seek(p().position + (d.seekOffset || SEEK_STEP))],
    ['seekbackward', (d) => p().seek(p().position - (d.seekOffset || SEEK_STEP))],
  ];
  active = new Map(handlers);
  for (const [action, h] of handlers) {
    try {
      ms.setActionHandler(action, h);
    } catch {
      /* action non prise en charge */
    }
  }

  let lastId: string | undefined;
  let pauseTimer: ReturnType<typeof setTimeout> | undefined;
  let lastPosAt = 0;
  const sync = () => {
    const s = p();
    const t = s.current();
    if (t?.videoId !== lastId) {
      lastId = t?.videoId;
      ms.metadata = t
        ? new MediaMetadata({ title: t.title, artist: artistNames(t.artists), album: t.album?.name || '', artwork: artwork(t) })
        : null;
    }
    const playing = !!t && (s.want || s.isPlaying);
    ms.playbackState = !t ? 'none' : playing ? 'playing' : 'paused';
    // Ordre important : avec deux lecteurs, Chromium retire de la session celui qui
    // se met en pause. Le lecteur YouTube doit donc s'arrêter avant le silence, pour
    // que la page garde la main et que le système affiche « en pause ».
    if (playing) {
      clearTimeout(pauseTimer);
      pauseTimer = undefined;
      if (silence.paused) silence.play().catch(() => {});
    } else if (!silence.paused && !pauseTimer) {
      pauseTimer = setTimeout(() => {
        pauseTimer = undefined;
        if (!(p().want || p().isPlaying)) silence.pause();
      }, PAUSE_DELAY_MS);
    }
    // La position n'est renvoyée qu'une fois par seconde : le système l'extrapole lui-même.
    const now = Date.now();
    if (t && s.duration > 0 && now - lastPosAt > 1000) {
      lastPosAt = now;
      try {
        ms.setPositionState({ duration: s.duration, position: Math.min(s.position, s.duration), playbackRate: s.isPlaying ? s.rate : 0 });
      } catch {
        /* position incohérente pendant un changement de titre */
      }
    }
  };
  sync();
  const unsub = usePlayer.subscribe(sync);

  return () => {
    unsub();
    clearTimeout(pauseTimer);
    active = undefined;
    for (const [action] of handlers) {
      try {
        ms.setActionHandler(action, null);
      } catch {
        /* rien */
      }
    }
    ms.metadata = null;
    ms.playbackState = 'none';
    silence.pause();
    URL.revokeObjectURL(silence.src);
  };
}
