import type { ArtistRef, Track } from '../../shared/types';

export function formatTime(sec: number | undefined): string {
  if (sec === undefined || !isFinite(sec) || sec < 0) return '–:––';
  const s = Math.floor(sec % 60);
  const m = Math.floor((sec / 60) % 60);
  const h = Math.floor(sec / 3600);
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export function formatTotal(tracks: Track[]): string {
  const total = tracks.reduce((a, t) => a + (t.duration || 0), 0);
  const h = Math.floor(total / 3600);
  const m = Math.round((total % 3600) / 60);
  const count = `${tracks.length} titre${tracks.length > 1 ? 's' : ''}`;
  if (!total) return count;
  return `${count} • ${h ? `${h} h ${m} min` : `${m} min`}`;
}

export const artistNames = (a: ArtistRef[] | undefined) => (a || []).map((x) => x.name).join(', ') || 'Artiste inconnu';

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return 'Bonne nuit';
  if (h < 12) return 'Bonjour';
  if (h < 18) return 'Bon après-midi';
  return 'Bonsoir';
}

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Miniature nette en petite taille (évite de charger 544 px pour 40 px). */
export function thumb(url: string | undefined, size: number): string | undefined {
  if (!url) return undefined;
  return url.replace(/=w\d+-h\d+/, `=w${size}-h${size}`);
}
