// Lancement de l'app Electron compilée, avec un dossier de données jetable.
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface Launched {
  app: ElectronApplication;
  page: Page;
  dataDir: string;
  logs: string[];
}

export async function launch(dataDir?: string): Promise<Launched> {
  const dir = dataDir || fs.mkdtempSync(path.join(os.tmpdir(), 'opensound-e2e-'));
  const app = await electron.launch({
    // aucun son pendant les tests ; interface en français (les scénarios cherchent des textes français)
    args: ['--mute-audio', '--lang=fr', path.join(__dirname, '..', '..')],
    env: { ...process.env, OPENSOUND_USER_DATA: dir, OPENSOUND_DEV: '' },
  });
  const page = await app.firstWindow();
  const logs: string[] = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack}`));
  await page.waitForSelector('[data-testid="search-input"]', { timeout: 30_000 });
  return { app, page, dataDir: dir, logs };
}

export const SHOTS = path.join(__dirname, '..', '..', 'test-results', 'shots');
export async function shot(page: Page, name: string) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}

/** Lit l'état du lecteur directement dans le store (via l'objet exposé en test). */
export function playerState(page: Page) {
  return page.evaluate(() => {
    const s = (window as any).__opensound?.player?.getState?.();
    if (!s) return null;
    const t = s.queue[s.index];
    return {
      index: s.index,
      queueLength: s.queue.length,
      isPlaying: s.isPlaying,
      position: s.position,
      duration: s.duration,
      videoId: t?.videoId,
      title: t?.title,
      shuffle: s.shuffle,
      repeat: s.repeat,
      volume: s.volume,
      muted: s.muted,
    };
  });
}

/** Attend que le lecteur joue vraiment (position qui avance). */
export async function waitPlaying(page: Page, opts: { minPos?: number; videoId?: string; timeout?: number } = {}) {
  const { minPos = 1, videoId, timeout = 45_000 } = opts;
  const start = Date.now();
  let last: Awaited<ReturnType<typeof playerState>> = null;
  while (Date.now() - start < timeout) {
    last = await playerState(page);
    if (last?.isPlaying && last.position >= minPos && (!videoId || last.videoId === videoId)) return last;
    await page.waitForTimeout(400);
  }
  throw new Error(`Le lecteur ne joue pas : ${JSON.stringify(last)}`);
}

export async function waitFor<T>(fn: () => Promise<T>, ok: (v: T) => boolean, timeout = 30_000, label = 'condition'): Promise<T> {
  const start = Date.now();
  let v: T = await fn();
  while (!ok(v)) {
    if (Date.now() - start > timeout) throw new Error(`Délai dépassé (${label}) : ${JSON.stringify(v)}`);
    await new Promise((r) => setTimeout(r, 300));
    v = await fn();
  }
  return v;
}

export function store(page: Page, expr: string) {
  return page.evaluate(expr);
}

export async function go(page: Page, hash: string) {
  await page.evaluate((h) => (location.hash = h), hash);
}

export async function search(page: Page, q: string, filter?: string) {
  await go(page, `#/search?q=${encodeURIComponent(q)}${filter ? `&f=${filter}` : ''}`);
  await page.waitForSelector(filter === 'songs' || filter === 'videos' ? '[data-testid="track-row"]' : '[data-testid="top-result"], [data-testid="media-card"]');
}
