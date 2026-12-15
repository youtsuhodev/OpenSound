// Stockage local de la bibliothèque (JSON dans le dossier de données de l'app).
// Écriture atomique (fichier temporaire + renommage) et sauvegarde de secours.

import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SETTINGS, type HistoryEntry, type LibraryData, type PlayStat, type ReleaseWatch } from '../shared/types';

/** nombre maximal de titres dont on garde le nombre d'écoutes */
export const MAX_STATS = 5000;

export function emptyLibrary(): LibraryData {
  return {
    version: 1,
    liked: [],
    playlists: [],
    saved: [],
    artists: [],
    history: [],
    stats: {},
    releases: { checkedAt: 0, known: {}, found: [] },
    settings: { ...DEFAULT_SETTINGS },
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const validTrack = (t: any) => isObj(t) && typeof t.videoId === 'string' && typeof t.title === 'string';

/** Écoutes : valide les entrées ; pour une bibliothèque plus ancienne, part de l'historique. */
function normalizeStats(raw: unknown, history: HistoryEntry[]): Record<string, PlayStat> {
  const out: Record<string, PlayStat> = {};
  if (isObj(raw)) {
    const valid = Object.entries(raw)
      .filter(([id, v]: [string, any]) => validTrack(v?.track) && v.track.videoId === id && Number(v.count) > 0)
      .map(([id, v]: [string, any]) => [id, { track: { ...v.track, artists: arr(v.track.artists) }, count: Math.floor(Number(v.count)), lastPlayedAt: Number(v.lastPlayedAt) || 0 }] as const)
      .sort((a, b) => b[1].lastPlayedAt - a[1].lastPlayedAt)
      .slice(0, MAX_STATS);
    for (const [id, v] of valid) out[id] = v;
    return out;
  }
  for (const h of history) if (!out[h.track.videoId]) out[h.track.videoId] = { track: h.track, count: 1, lastPlayedAt: Number(h.playedAt) || 0 };
  return out;
}

function normalizeReleases(raw: unknown): ReleaseWatch {
  if (!isObj(raw)) return { checkedAt: 0, known: {}, found: [] };
  const known: Record<string, string[]> = {};
  if (isObj(raw.known)) for (const [id, ids] of Object.entries(raw.known)) known[id] = arr<unknown>(ids).filter((x): x is string => typeof x === 'string');
  return {
    checkedAt: Number(raw.checkedAt) || 0,
    known,
    found: arr<any>(raw.found).filter((r) => isObj(r) && typeof r.id === 'string' && typeof r.title === 'string' && typeof r.artistId === 'string'),
  };
}

/** Valide et complète des données (fichier abîmé, import, ancienne version). */
export function normalizeLibrary(raw: unknown): LibraryData {
  const base = emptyLibrary();
  if (!isObj(raw)) return base;
  const history = arr<any>(raw.history).filter((h) => isObj(h) && validTrack(h.track)).slice(0, 500);
  return {
    version: 1,
    liked: arr<any>(raw.liked).filter(validTrack).map((t) => ({ ...t, artists: arr(t.artists) })),
    playlists: arr<any>(raw.playlists)
      .filter((p) => isObj(p) && typeof p.id === 'string' && typeof p.name === 'string')
      .map((p) => ({
        ...p,
        tracks: arr<any>(p.tracks).filter(validTrack),
        createdAt: Number(p.createdAt) || Date.now(),
        updatedAt: Number(p.updatedAt) || Date.now(),
      })),
    saved: arr<any>(raw.saved).filter((s) => isObj(s) && typeof s.id === 'string' && (s.kind === 'album' || s.kind === 'playlist')),
    artists: arr<any>(raw.artists).filter((a) => isObj(a) && typeof a.id === 'string'),
    history,
    stats: normalizeStats(raw.stats, history),
    releases: normalizeReleases(raw.releases),
    settings: { ...base.settings, ...(isObj(raw.settings) ? raw.settings : {}) },
    player: isObj(raw.player) && Array.isArray(raw.player.queue) ? (raw.player as any) : undefined,
  };
}

export class LibraryStore {
  private file: string;
  private data: LibraryData;
  private timer?: NodeJS.Timeout;
  /** Vrai au premier lancement (aucun fichier de bibliothèque). */
  readonly isNew: boolean;

  constructor(dir: string) {
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'library.json');
    this.isNew = !fs.existsSync(this.file) && !fs.existsSync(this.file + '.bak');
    this.data = this.read();
  }

  private read(): LibraryData {
    for (const f of [this.file, this.file + '.bak']) {
      try {
        if (fs.existsSync(f)) return normalizeLibrary(JSON.parse(fs.readFileSync(f, 'utf-8')));
      } catch {
        // fichier illisible : on tente la copie de secours
      }
    }
    return emptyLibrary();
  }

  get(): LibraryData {
    return this.data;
  }

  /** Remplace les données et les écrit sur disque (regroupé toutes les 300 ms). */
  set(next: unknown) {
    this.data = normalizeLibrary(next);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 300);
  }

  flush() {
    clearTimeout(this.timer);
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    if (fs.existsSync(this.file)) fs.copyFileSync(this.file, this.file + '.bak');
    fs.renameSync(tmp, this.file);
  }

  exportTo(file: string) {
    fs.writeFileSync(file, JSON.stringify(this.data, null, 2));
  }

  importFrom(file: string): LibraryData {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf-8'));
    if (!isObj(parsed) || !('liked' in parsed || 'playlists' in parsed)) throw new Error("Ce fichier n'est pas une sauvegarde OpenSound");
    this.data = normalizeLibrary(parsed);
    this.flush();
    return this.data;
  }
}
