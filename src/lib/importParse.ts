// Lecture des sources d'import de playlists : liens et fichiers CSV.
// Logique pure (testée dans tests/unit/import.test.ts).

import type { ImportEntry } from '../../shared/types';

export type ImportLink = { kind: 'spotify'; type: 'playlist' | 'album'; id: string } | { kind: 'youtube'; playlistId: string };

/** Reconnaît un lien de playlist Spotify ou YouTube (Music). */
export function parseImportLink(input: string): ImportLink | null {
  const s = input.trim();
  const sp = s.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?(playlist|album)\/([A-Za-z0-9]{10,})/) || s.match(/^spotify:(playlist|album):([A-Za-z0-9]{10,})$/);
  if (sp) return { kind: 'spotify', type: sp[1] as 'playlist' | 'album', id: sp[2] };
  const yt = s.match(/(?:youtube\.com|youtu\.be)\/.*[?&]list=([A-Za-z0-9_-]{10,})/);
  if (yt) return { kind: 'youtube', playlistId: yt[1] };
  // Identifiant de playlist YouTube collé tel quel (PL…, OLAK5uy_…, VL…)
  if (/^(VL)?(PL|OLAK5uy_|RD)[A-Za-z0-9_-]{10,}$/.test(s)) return { kind: 'youtube', playlistId: s.replace(/^VL/, '') };
  return null;
}

/** Découpe un fichier CSV (guillemets, virgules ou points-virgules, retours à la ligne dans les champs). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] || '';
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === sep) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim()));
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Noms de colonnes reconnus (Exportify, Soundiiz, TuneMyMusic, export maison). */
const COLUMNS = {
  title: ['track name', 'title', 'name', 'song', 'song name', 'track', 'titre', 'nom du titre', 'morceau'],
  artist: ['artist name s', 'artist names', 'artist name', 'artist', 'artists', 'artiste', 'artistes', 'nom de l artiste'],
  album: ['album name', 'album', 'album title', 'nom de l album'],
  durationMs: ['duration ms', 'track duration ms', 'duree ms'],
  duration: ['duration', 'length', 'time', 'duree'],
};

function durationOf(v: string | undefined, ms: boolean): number | undefined {
  if (!v) return undefined;
  const s = v.trim();
  if (/^\d+:\d{2}(:\d{2})?$/.test(s)) return s.split(':').reduce((acc, p) => acc * 60 + Number(p), 0);
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.round(ms ? n / 1000 : n);
}

/** Lignes d'un CSV avec en-tête : titre et artiste obligatoires. */
export function entriesFromCsv(text: string): ImportEntry[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const head = rows[0].map(norm);
  const find = (names: string[]) => {
    for (const n of names) {
      const i = head.indexOf(n);
      if (i >= 0) return i;
    }
    return -1;
  };
  const ti = find(COLUMNS.title);
  const ai = find(COLUMNS.artist);
  if (ti < 0 || ai < 0) return [];
  const albi = find(COLUMNS.album);
  const dmi = find(COLUMNS.durationMs);
  const di = find(COLUMNS.duration);
  return rows
    .slice(1)
    .map((r) => ({
      title: (r[ti] || '').trim(),
      // Exportify sépare plusieurs artistes par des virgules : on garde le premier pour la recherche
      artist: (r[ai] || '').split(/\s*[,;]\s*/)[0].trim(),
      album: albi >= 0 ? r[albi]?.trim() || undefined : undefined,
      duration: dmi >= 0 ? durationOf(r[dmi], true) : di >= 0 ? durationOf(r[di], false) : undefined,
    }))
    .filter((e) => e.title);
}

/** Texte brut, une ligne par titre : « Artiste - Titre ». */
export function entriesFromText(text: string): ImportEntry[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^(.+?)\s+[-–—]\s+(.+)$/);
      return m ? { artist: m[1].trim(), title: m[2].trim() } : { artist: '', title: l };
    });
}

/** Choisit le bon lecteur selon le contenu du fichier. */
export function entriesFromFile(name: string, text: string): ImportEntry[] {
  if (/\.(csv|tsv)$/i.test(name)) return entriesFromCsv(text);
  const csv = entriesFromCsv(text);
  return csv.length ? csv : entriesFromText(text);
}
