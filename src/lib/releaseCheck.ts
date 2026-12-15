// Lance la vérification des nouvelles sorties et prévient l'utilisateur.

import type { NewRelease } from '../../shared/types';
import { getT } from '../i18n';
import { useLibrary } from '../store/library';
import { toast } from '../store/ui';
import { bridge, ytm } from './api';
import { CHECK_EVERY, artistReleases, diffReleases, mergeWatch } from './releases';

/** pause entre deux artistes, pour ne pas bombarder YouTube Music */
const SPACING_MS = 700;
let running = false;

/** Renvoie les nouveautés trouvées, ou null si rien n'a pu être vérifié (désactivé, déjà en cours, hors ligne). */
export async function checkReleases(force = false): Promise<NewRelease[] | null> {
  const lib = useLibrary.getState();
  if (running || !lib.loaded || !lib.settings.releaseAlerts || !lib.artists.length) return null;
  if (!force && Date.now() - lib.releases.checkedAt < CHECK_EVERY) return null;
  running = true;
  try {
    const followed = lib.artists.slice();
    const updates: Record<string, string[]> = {};
    const fresh: NewRelease[] = [];
    let ok = 0;
    for (const a of followed) {
      try {
        const page = await ytm.artist(a.id);
        const { known, fresh: f } = diffReleases(useLibrary.getState().releases.known[a.id], artistReleases(page, a));
        updates[a.id] = known;
        fresh.push(...f);
        ok++;
      } catch {
        // artiste introuvable ou hors ligne : on réessaiera la prochaine fois
      }
      await new Promise((r) => setTimeout(r, SPACING_MS));
    }
    // Hors ligne : rien n'a pu être vérifié, on ne note pas la vérification comme faite.
    if (!ok) return null;
    const now = useLibrary.getState();
    now.setReleases(mergeWatch(now.releases, now.artists.map((a) => a.id), updates, fresh));
    if (fresh.length) announce(fresh);
    return fresh;
  } finally {
    running = false;
  }
}

function announce(fresh: NewRelease[]) {
  const t = getT().releases;
  const first = fresh[0];
  const title = fresh.length === 1 ? t.notifyOne(first.artistName) : t.notifyMany(fresh.length);
  const body = fresh.length === 1 ? first.title : fresh.slice(0, 3).map((r) => `${r.artistName} · ${r.title}`).join('\n');
  toast(fresh.length === 1 ? t.toastOne(first.artistName, first.title) : title);
  try {
    const n = new Notification(title, { body, icon: first.thumbnail });
    n.onclick = () => {
      bridge().window.showMain();
      window.location.hash = fresh.length === 1 ? `#/album/${first.id}` : '#/';
    };
  } catch {
    // notifications indisponibles : le message dans l'app suffit
  }
}

/** Vérifie au démarrage (après un court délai), puis chaque heure si 12 h se sont écoulées. */
export function startReleaseWatch(): () => void {
  const first = setTimeout(() => void checkReleases(), 20_000);
  const every = setInterval(() => void checkReleases(), 60 * 60 * 1000);
  return () => {
    clearTimeout(first);
    clearInterval(every);
  };
}
