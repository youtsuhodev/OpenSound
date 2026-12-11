// État des mises à jour, reçu du processus principal.
import { create } from 'zustand';
import type { UpdateStatus } from '../../shared/types';
import { getT } from '../i18n';
import { bridge } from '../lib/api';
import { toast } from './ui';

export const useUpdate = create<{ status: UpdateStatus | null }>(() => ({ status: null }));

let started = false;
/** Écoute les changements d'état et prévient une seule fois par version trouvée. */
export function startUpdateListener() {
  const api = bridge()?.update;
  if (started || !api) return;
  started = true;
  let announced = '';
  const apply = (s: UpdateStatus) => {
    useUpdate.setState({ status: s });
    const key = `${s.state}-${s.version}`;
    if (s.version && key !== announced && (s.state === 'ready' || s.state === 'available')) {
      announced = key;
      const t = getT().update;
      toast(s.state === 'ready' ? t.toastReady(s.version) : t.toastAvailable(s.version));
    }
  };
  api.get().then(apply, () => {});
  api.onStatus(apply);
}

export const checkForUpdates = () => bridge().update.check();
export const installUpdate = () => bridge().update.install();
export const openReleasePage = (s: UpdateStatus) => bridge().app.openExternal(s.releaseUrl);
