import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { emptyLibrary, LibraryStore, normalizeLibrary } from '../../electron/library';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'os-lib-'));
const track = { videoId: 'abcdefghijk', title: 'Titre', artists: [{ name: 'A' }] };

describe('bibliothèque', () => {
  it('normalise des données abîmées', () => {
    const d = normalizeLibrary({
      liked: [track, { title: 'sans id' }, null],
      playlists: [{ id: 'p', name: 'P', tracks: [track, 42] }, { name: 'sans id' }],
      saved: [{ kind: 'album', id: 'MPRE1', title: 'A' }, { kind: 'film', id: 'x' }],
      settings: { volume: 0.3, inconnu: true },
    });
    expect(d.liked).toHaveLength(1);
    expect(d.playlists).toHaveLength(1);
    expect(d.playlists[0].tracks).toHaveLength(1);
    expect(d.saved).toHaveLength(1);
    expect(d.settings.volume).toBe(0.3);
    expect(d.settings.autoplay).toBe(true);
    expect(normalizeLibrary('nimporte quoi')).toEqual(emptyLibrary());
  });

  it('enregistre, relit, et garde une copie de secours', () => {
    const dir = tmp();
    const a = new LibraryStore(dir);
    a.set({ ...emptyLibrary(), liked: [track] });
    a.flush();
    a.set({ ...emptyLibrary(), liked: [track, { ...track, videoId: 'bbbbbbbbbbb' }] });
    a.flush();
    expect(new LibraryStore(dir).get().liked).toHaveLength(2);
    // Fichier principal corrompu : on repart de la sauvegarde
    fs.writeFileSync(path.join(dir, 'library.json'), '{ cassé');
    expect(new LibraryStore(dir).get().liked).toHaveLength(1);
  });

  it('exporte et importe ; refuse un fichier étranger', () => {
    const dir = tmp();
    const s = new LibraryStore(dir);
    s.set({ ...emptyLibrary(), liked: [track] });
    const file = path.join(dir, 'export.json');
    s.exportTo(file);
    const other = new LibraryStore(tmp());
    expect(other.importFrom(file).liked).toHaveLength(1);
    const bad = path.join(dir, 'bad.json');
    fs.writeFileSync(bad, JSON.stringify({ foo: 1 }));
    expect(() => other.importFrom(bad)).toThrow(/sauvegarde OpenSound/);
  });
});
