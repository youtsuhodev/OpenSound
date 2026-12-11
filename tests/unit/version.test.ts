import { describe, expect, it } from 'vitest';
import { compareVersions } from '../../shared/version';

describe('compareVersions', () => {
  it('détecte une version plus récente', () => {
    expect(compareVersions('2.0.3', '2.0.2')).toBeGreaterThan(0);
    expect(compareVersions('2.1.0', '2.0.9')).toBeGreaterThan(0);
    expect(compareVersions('10.0.0', '9.9.9')).toBeGreaterThan(0);
  });
  it('accepte le préfixe v ou V', () => {
    expect(compareVersions('V2.0.2', '2.0.2')).toBe(0);
    expect(compareVersions('v2.0.1', 'V2.0.2')).toBeLessThan(0);
  });
  it('gère les versions incomplètes', () => {
    expect(compareVersions('2.1', '2.1.0')).toBe(0);
    expect(compareVersions('3', '2.9.9')).toBeGreaterThan(0);
  });
});
