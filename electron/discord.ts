// Statut « En train d'écouter » sur Discord (facultatif, désactivé par défaut).

import type { Track } from '../shared/types';

const CLIENT_ID = '1488337584739319848';

export class DiscordPresence {
  private client: any = null;
  private ready = false;
  private enabled = false;
  private connecting = false;
  private last: { track: Track | null; playing: boolean; position: number } = { track: null, playing: false, position: 0 };

  setEnabled(on: boolean) {
    if (on === this.enabled) return;
    this.enabled = on;
    if (on) this.connect();
    else this.disconnect();
  }

  private async connect() {
    if (this.connecting || this.ready) return;
    this.connecting = true;
    try {
      // Chargé à la demande : le module n'est pas utile si l'option est coupée.
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const RPC = require('discord-rpc');
      const client = new RPC.Client({ transport: 'ipc' });
      client.on('ready', () => {
        this.ready = true;
        this.push();
      });
      client.on('disconnected', () => {
        this.ready = false;
        this.client = null;
      });
      this.client = client;
      await client.login({ clientId: CLIENT_ID });
    } catch {
      // Discord n'est pas lancé : on réessaiera au prochain changement de titre.
      this.client = null;
      this.ready = false;
    } finally {
      this.connecting = false;
    }
  }

  private disconnect() {
    try {
      this.client?.clearActivity?.();
      this.client?.destroy?.();
    } catch {
      /* rien */
    }
    this.client = null;
    this.ready = false;
  }

  update(track: Track | null, playing: boolean, position: number) {
    this.last = { track, playing, position };
    if (!this.enabled) return;
    if (!this.ready) {
      this.connect();
      return;
    }
    this.push();
  }

  private push() {
    const { track, playing, position } = this.last;
    if (!this.client || !this.ready) return;
    if (!track || !playing) {
      this.client.clearActivity().catch(() => {});
      return;
    }
    const now = Date.now();
    const activity: Record<string, unknown> = {
      details: track.title.slice(0, 128),
      state: (track.artists.map((a) => a.name).join(', ') || 'Artiste inconnu').slice(0, 128),
      largeImageKey: track.thumbnail && track.thumbnail.startsWith('https') ? track.thumbnail : 'music',
      largeImageText: (track.album?.name || 'OpenSound').slice(0, 128),
      startTimestamp: Math.floor((now - position * 1000) / 1000),
      instance: false,
    };
    if (track.duration) activity.endTimestamp = Math.floor((now + (track.duration - position) * 1000) / 1000);
    this.client.setActivity(activity).catch(() => {});
  }

  destroy() {
    this.disconnect();
  }
}
