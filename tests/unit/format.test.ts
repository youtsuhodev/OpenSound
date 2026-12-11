import { beforeEach, describe, expect, it } from 'vitest';
import { artistNames, formatTime, formatTotal, greeting, thumb } from '../../src/lib/format';
import { setUiLanguage } from '../../src/i18n';

describe('formatage', () => {
  beforeEach(() => setUiLanguage('fr'));
  it('durées', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65.9)).toBe('1:05');
    expect(formatTime(3723)).toBe('1:02:03');
    expect(formatTime(undefined)).toBe('–:––');
    expect(formatTime(NaN)).toBe('–:––');
  });
  it('totaux', () => {
    const t = (d: number) => ({ videoId: 'x', title: 'x', artists: [], duration: d });
    expect(formatTotal([t(120), t(180)])).toBe('2 titres • 5 min');
    expect(formatTotal([t(3600), t(1800)])).toBe('2 titres • 1 h 30 min');
    expect(formatTotal([{ videoId: 'x', title: 'x', artists: [] }])).toBe('1 titre');
  });
  it('divers', () => {
    expect(artistNames([{ name: 'A' }, { name: 'B' }])).toBe('A, B');
    expect(artistNames([])).toBe('Artiste inconnu');
    expect(greeting(new Date(2026, 0, 1, 9))).toBe('Bonjour');
    expect(greeting(new Date(2026, 0, 1, 21))).toBe('Bonsoir');
    expect(thumb('https://x/a=w544-h544-l90', 80)).toBe('https://x/a=w80-h80-l90');
  });
  it('en anglais', () => {
    setUiLanguage('en');
    const t = (d: number) => ({ videoId: 'x', title: 'x', artists: [], duration: d });
    expect(formatTotal([t(3600), t(1800)])).toBe('2 songs • 1 hr 30 min');
    expect(formatTotal([{ videoId: 'x', title: 'x', artists: [] }])).toBe('1 song');
    expect(artistNames([])).toBe('Unknown artist');
    expect(greeting(new Date(2026, 0, 1, 9))).toBe('Good morning');
  });
});
