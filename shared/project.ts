// Adresses du projet sur GitHub.

export const REPO = 'youtsuhodev/OpenSound';
export const REPO_URL = `https://github.com/${REPO}`;
export const CREATOR = 'youtsuhodev';

export interface Contributor {
  login: string;
  avatar: string;
  url: string;
  contributions: number;
}

/** Lien vers le formulaire « Signaler un bug », avec la version et le système déjà remplis. */
export function bugReportUrl(version?: string, os?: string): string {
  const q = new URLSearchParams({ template: 'bug_report.yml' });
  if (version) q.set('version', version);
  if (os) q.set('os', os);
  return `${REPO_URL}/issues/new?${q}`;
}
