// Statut « Écoute OpenSound » sur Discord (facultatif, désactivé par défaut).
//
// Client IPC minimal plutôt que la librairie discord-rpc : celle-ci se connecte
// au premier tube discord-ipc-N qui existe, même s'il appartient à un programme
// qui ne répond jamais (elle reste alors bloquée). Ici, chaque tube est essayé
// avec un délai, et on garde le premier qui répond à la poignée de main.

import net from 'node:net';
import { randomUUID } from 'node:crypto';
import { REPO_URL } from '../shared/project';
import type { Track } from '../shared/types';

const CLIENT_ID = '1581057007643922582';
const HANDSHAKE_TIMEOUT_MS = 2500;
const RETRY_MS = 15_000;
const DOWNLOAD_URL = `${REPO_URL}/releases/latest`;

enum Op {
  Handshake = 0,
  Frame = 1,
  Close = 2,
  Ping = 3,
  Pong = 4,
}

function pipePath(n: number): string {
  if (process.platform === 'win32') return `\\\\?\\pipe\\discord-ipc-${n}`;
  const dir = process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || process.env.TMP || process.env.TEMP || '/tmp';
  return `${dir.replace(/\/$/, '')}/discord-ipc-${n}`;
}

function encode(op: Op, payload: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(payload));
  const header = Buffer.alloc(8);
  header.writeInt32LE(op, 0);
  header.writeInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}

/** Ouvre le tube n et fait la poignée de main ; rejette si pas de réponse READY. */
function tryPipe(n: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection(pipePath(n));
    let buf = Buffer.alloc(0);
    const fail = (why: string) => {
      clearTimeout(timer);
      sock.destroy();
      reject(new Error(`discord-ipc-${n} : ${why}`));
    };
    const timer = setTimeout(() => fail('pas de réponse'), HANDSHAKE_TIMEOUT_MS);
    sock.once('error', (e) => fail(String((e as NodeJS.ErrnoException).code || e.message)));
    sock.once('connect', () => sock.write(encode(Op.Handshake, { v: 1, client_id: CLIENT_ID })));
    const onData = (d: Buffer) => {
      buf = Buffer.concat([buf, d]);
      if (buf.length < 8) return;
      const len = buf.readInt32LE(4);
      if (buf.length < 8 + len) return;
      sock.off('data', onData);
      clearTimeout(timer);
      try {
        const msg = JSON.parse(buf.subarray(8, 8 + len).toString());
        if (msg.evt === 'READY') {
          sock.removeAllListeners('error');
          resolve(sock);
        } else fail(msg.data?.message || 'refusé');
      } catch {
        fail('réponse illisible');
      }
    };
    sock.on('data', onData);
  });
}

async function connectAny(): Promise<net.Socket> {
  let lastError: unknown;
  for (let n = 0; n < 10; n++) {
    try {
      return await tryPipe(n);
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError ?? new Error('Discord introuvable');
}

export class DiscordPresence {
  private sock: net.Socket | null = null;
  private enabled = false;
  private connecting = false;
  private lastAttempt = 0;
  private last: { track: Track | null; playing: boolean; position: number } = { track: null, playing: false, position: 0 };

  /** @param downloadLabel texte du bouton de téléchargement, dans la langue de l'interface */
  constructor(private readonly downloadLabel: () => string) {}

  setEnabled(on: boolean) {
    if (on === this.enabled) return;
    this.enabled = on;
    if (on) this.connect();
    else this.disconnect();
  }

  private async connect() {
    if (this.connecting || this.sock || !this.enabled) return;
    this.connecting = true;
    this.lastAttempt = Date.now();
    try {
      const sock = await connectAny();
      if (!this.enabled) {
        sock.destroy();
        return;
      }
      this.sock = sock;
      sock.on('data', (d) => this.onData(d));
      const drop = () => {
        if (this.sock === sock) this.sock = null;
      };
      sock.on('close', drop);
      sock.on('error', drop);
      this.push();
    } catch (e) {
      console.warn('[discord]', (e as Error).message);
    } finally {
      this.connecting = false;
    }
  }

  private onData(d: Buffer) {
    // On ne lit que les PING pour y répondre ; le reste (accusés) est ignoré.
    let off = 0;
    while (off + 8 <= d.length) {
      const op = d.readInt32LE(off);
      const len = d.readInt32LE(off + 4);
      if (op === Op.Ping) this.sock?.write(encode(Op.Pong, JSON.parse(d.subarray(off + 8, off + 8 + len).toString() || '{}')));
      if (op === Op.Close) this.sock?.destroy();
      off += 8 + len;
    }
  }

  private send(activity: Record<string, unknown> | null) {
    this.sock?.write(encode(Op.Frame, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity }, nonce: randomUUID() }));
  }

  private disconnect() {
    try {
      this.send(null);
      this.sock?.end();
    } catch {
      /* rien */
    }
    this.sock = null;
  }

  update(track: Track | null, playing: boolean, position: number) {
    this.last = { track, playing, position };
    if (!this.enabled) return;
    if (!this.sock) {
      // Discord fermé : on réessaie au plus toutes les 15 s.
      if (Date.now() - this.lastAttempt > RETRY_MS) this.connect();
      return;
    }
    this.push();
  }

  private push() {
    if (!this.sock) return;
    const { track, playing, position } = this.last;
    if (!track || !playing) {
      this.send(null);
      return;
    }
    const now = Date.now();
    const timestamps: Record<string, number> = { start: Math.round(now - position * 1000) };
    if (track.duration) timestamps.end = Math.round(now + (track.duration - position) * 1000);
    const image = track.thumbnail?.startsWith('https') ? track.thumbnail : undefined;
    this.send({
      type: 2, // « Écoute »
      details: track.title.slice(0, 128),
      state: (track.artists.map((a) => a.name).join(', ') || 'Artiste inconnu').slice(0, 128),
      timestamps,
      assets: {
        ...(image ? { large_image: image } : {}),
        large_text: (track.album?.name || 'OpenSound').slice(0, 128),
      },
      // Visible par les autres sur le profil (Discord n'affiche pas les boutons à soi-même).
      buttons: [{ label: this.downloadLabel().slice(0, 32), url: DOWNLOAD_URL }],
      instance: false,
    });
  }

  destroy() {
    this.disconnect();
  }
}
