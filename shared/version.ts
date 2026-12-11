/** Compare deux versions « 1.2.3 » (préfixe v/V accepté) ; > 0 si a est plus récente que b. */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string) => v.trim().replace(/^[vV]/, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}
