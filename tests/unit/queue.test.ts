import { describe, expect, it } from 'vitest';
import type { Track } from '../../shared/types';
import * as Q from '../../src/lib/queue';

const t = (n: number): Track => ({ videoId: `vid${String(n).padStart(8, '0')}`, title: `T${n}`, artists: [] });
const base = (n = 5, index = 0): Q.QueueState => ({ queue: Array.from({ length: n }, (_, i) => t(i)), index, shuffle: false, repeat: 'off' });
const seq = (vals: number[]) => {
  let i = 0;
  return () => vals[i++ % vals.length];
};

describe('file de lecture', () => {
  it('suivant / précédent sans répétition', () => {
    expect(Q.nextIndex(base(5, 0), false)).toBe(1);
    expect(Q.nextIndex(base(5, 4), false)).toBe(-1);
    expect(Q.prevIndex(base(5, 2))).toBe(1);
    expect(Q.prevIndex(base(5, 0))).toBe(0);
    expect(Q.nextIndex({ ...base(0), index: -1 }, true)).toBe(-1);
  });

  it('répéter la file', () => {
    const s = { ...base(5, 4), repeat: 'all' as const };
    expect(Q.nextIndex(s, true)).toBe(0);
    expect(Q.prevIndex({ ...s, index: 0 })).toBe(4);
  });

  it('répéter un titre seulement en automatique', () => {
    const s = { ...base(5, 2), repeat: 'one' as const };
    expect(Q.nextIndex(s, true)).toBe(2);
    expect(Q.nextIndex(s, false)).toBe(3);
  });

  it("l'aléatoire garde le titre en cours en tête et se désactive proprement", () => {
    const s = base(6, 3);
    const on = Q.toggleShuffle(s, seq([0.1, 0.9, 0.5, 0.3, 0.7]));
    expect(on.shuffle).toBe(true);
    expect(on.index).toBe(0);
    expect(on.queue[0]).toBe(s.queue[3]);
    expect(new Set(on.queue)).toEqual(new Set(s.queue));
    const off = Q.toggleShuffle(on);
    expect(off.shuffle).toBe(false);
    expect(off.queue).toEqual(s.queue);
    expect(off.index).toBe(3);
  });

  it('les titres ajoutés pendant l’aléatoire restent après sa désactivation', () => {
    const on = Q.toggleShuffle(base(3, 0));
    const added = Q.append(on, [t(99)]);
    const off = Q.toggleShuffle(added);
    expect(off.queue.map((x) => x.title)).toEqual(['T0', 'T1', 'T2', 'T99']);
  });

  it('insérer ensuite, ajouter, retirer, déplacer', () => {
    let s = Q.insertNext(base(3, 0), [t(10)]);
    expect(s.queue.map((x) => x.title)).toEqual(['T0', 'T10', 'T1', 'T2']);
    s = Q.append(s, [t(11)]);
    expect(s.queue.at(-1)!.title).toBe('T11');
    s = Q.removeAt({ ...s, index: 2 }, 0);
    expect(s.index).toBe(1);
    expect(s.queue[s.index].title).toBe('T1');
    s = Q.move(s, 1, 3);
    expect(s.index).toBe(3);
    expect(s.queue[3].title).toBe('T1');
    expect(Q.move(s, 0, 99)).toBe(s);
    expect(Q.removeAt(s, 42)).toBe(s);
  });

  it('ajouter à une file vide sélectionne le premier titre', () => {
    const empty: Q.QueueState = { queue: [], index: -1, shuffle: false, repeat: 'off' };
    expect(Q.append(empty, [t(1)]).index).toBe(0);
    expect(Q.insertNext(empty, [t(1)]).index).toBe(0);
  });

  it('vider « à suivre » garde le titre en cours', () => {
    const s = Q.clearUpcoming(base(5, 1));
    expect(s.queue.map((x) => x.title)).toEqual(['T0', 'T1']);
    expect(s.index).toBe(1);
  });

  it('mélange équitable (toutes les positions possibles)', () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 3000; i++) {
      const k = Q.shuffled([1, 2, 3]).join('');
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    expect(counts.size).toBe(6);
    for (const c of counts.values()) expect(c).toBeGreaterThan(350);
  });
});
