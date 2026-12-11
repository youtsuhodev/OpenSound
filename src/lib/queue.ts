// Logique pure de la file de lecture (testée unitairement).

import type { RepeatMode, Track } from '../../shared/types';

export interface QueueState {
  queue: Track[];
  index: number; // -1 = rien
  shuffle: boolean;
  repeat: RepeatMode;
  originalQueue?: Track[]; // ordre d'origine quand l'aléatoire est actif
}

/** Mélange Fisher-Yates ; `rand` injectable pour les tests. */
export function shuffled<T>(arr: T[], rand: () => number = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Indice suivant. `auto` = fin naturelle du titre (la répétition d'un titre ne
 * s'applique qu'en automatique ; un clic sur « suivant » passe au titre suivant).
 * Renvoie -1 s'il n'y a plus rien à lire.
 */
export function nextIndex(s: QueueState, auto: boolean): number {
  if (!s.queue.length) return -1;
  if (auto && s.repeat === 'one') return s.index;
  if (s.index + 1 < s.queue.length) return s.index + 1;
  return s.repeat === 'all' ? 0 : -1;
}

export function prevIndex(s: QueueState): number {
  if (!s.queue.length) return -1;
  if (s.index > 0) return s.index - 1;
  return s.repeat === 'all' ? s.queue.length - 1 : 0;
}

/** Active ou coupe l'aléatoire en gardant le titre en cours à sa place. */
export function toggleShuffle(s: QueueState, rand?: () => number): QueueState {
  const current = s.queue[s.index];
  if (!s.shuffle) {
    const rest = s.queue.filter((_, i) => i !== s.index);
    const queue = current ? [current, ...shuffled(rest, rand)] : shuffled(rest, rand);
    return { ...s, shuffle: true, originalQueue: s.queue, queue, index: current ? 0 : -1 };
  }
  const original = s.originalQueue || s.queue;
  // Les titres ajoutés pendant l'aléatoire sont conservés, à la fin.
  const extra = s.queue.filter((t) => !original.includes(t));
  const queue = [...original.filter((t) => s.queue.includes(t)), ...extra];
  const index = current ? queue.indexOf(current) : -1;
  return { ...s, shuffle: false, originalQueue: undefined, queue, index };
}

/** Insère juste après le titre en cours. */
export function insertNext(s: QueueState, tracks: Track[]): QueueState {
  const at = s.index + 1;
  const queue = [...s.queue.slice(0, at), ...tracks, ...s.queue.slice(at)];
  return {
    ...s,
    queue,
    index: s.index < 0 && queue.length ? 0 : s.index,
    originalQueue: s.originalQueue ? [...s.originalQueue, ...tracks] : undefined,
  };
}

export function append(s: QueueState, tracks: Track[]): QueueState {
  return {
    ...s,
    queue: [...s.queue, ...tracks],
    index: s.index < 0 && tracks.length ? 0 : s.index,
    originalQueue: s.originalQueue ? [...s.originalQueue, ...tracks] : undefined,
  };
}

export function removeAt(s: QueueState, i: number): QueueState {
  if (i < 0 || i >= s.queue.length) return s;
  const removed = s.queue[i];
  const queue = s.queue.filter((_, k) => k !== i);
  let index = s.index;
  if (i < s.index) index--;
  else if (i === s.index) index = Math.min(index, queue.length - 1);
  return { ...s, queue, index, originalQueue: s.originalQueue?.filter((t) => t !== removed) };
}

export function move(s: QueueState, from: number, to: number): QueueState {
  if (from === to || from < 0 || to < 0 || from >= s.queue.length || to >= s.queue.length) return s;
  const queue = s.queue.slice();
  const [t] = queue.splice(from, 1);
  queue.splice(to, 0, t);
  let index = s.index;
  if (from === s.index) index = to;
  else if (from < s.index && to >= s.index) index--;
  else if (from > s.index && to <= s.index) index++;
  return { ...s, queue, index };
}

/** Garde seulement le titre en cours et ce qui précède (vider « À suivre »). */
export function clearUpcoming(s: QueueState): QueueState {
  const queue = s.queue.slice(0, s.index + 1);
  return { ...s, queue, originalQueue: s.originalQueue ? queue.slice() : undefined };
}
