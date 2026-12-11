import { describe, expect, it } from 'vitest';
import { cleanTitle, parseLrc } from '../../electron/lyrics';

describe('paroles', () => {
  it('lit le format LRC', () => {
    const l = parseLrc('[ar:Daft Punk]\n[00:48.45]Let the music in tonight\n[00:50.99]Just turn on the music\n[01:02.5][02:10.00]Refrain\n[03:00.00]');
    expect(l[0]).toEqual({ time: 48.45, text: 'Let the music in tonight' });
    expect(l.map((x) => x.text)).toEqual(['Let the music in tonight', 'Just turn on the music', 'Refrain', 'Refrain', '']);
    expect(l[2].time).toBeCloseTo(62.5);
    expect(l[3].time).toBe(130);
  });

  it('nettoie les titres YouTube', () => {
    expect(cleanTitle('Get Lucky (Official Audio) ft. Pharrell Williams')).toBe('Get Lucky');
    expect(cleanTitle('Instant Crush (feat. Julian Casablancas)')).toBe('Instant Crush');
    expect(cleanTitle('Alors on danse [Clip officiel]')).toBe('Alors on danse');
    expect(cleanTitle('One More Time (Radio Edit)')).toBe('One More Time (Radio Edit)');
  });
});
