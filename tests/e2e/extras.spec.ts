// Partage, vitesse de lecture, playlists intelligentes, import, nouvelles sorties (réseau requis).
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { go, launch, playerState, search, shot, store, waitFor, waitPlaying, type Launched } from './app';

test.describe.configure({ mode: 'serial' });

let L: Launched;
let page: Page;
const rows = () => page.locator('[data-testid="track-row"]');
const toast = () => page.locator('[data-testid="toast"]').last();
const DAFT_PUNK = 'UCRr1xG_2WIDs18a6cIiCxeA';

test.beforeAll(async () => {
  L = await launch();
  page = L.page;
  page.on('dialog', (d) => d.accept());
});

test.afterAll(async () => {
  const errors = L.logs.filter((l) => l.startsWith('[pageerror]'));
  await L.app.close().catch(() => {});
  expect(errors, `Erreurs JavaScript dans l'interface :\n${errors.join('\n')}`).toEqual([]);
});

test('copier le lien et le titre', async () => {
  await search(page, 'daft punk get lucky', 'songs');
  const id = await rows().first().getAttribute('data-video-id');
  await rows().first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Copier le lien' }).click();
  await expect(toast()).toContainText('Lien copié');
  expect(await L.app.evaluate(({ clipboard }) => clipboard.readText())).toBe(`https://music.youtube.com/watch?v=${id}`);
  await rows().first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: /Copier « Titre – Artiste »/ }).click();
  await expect(toast()).toContainText('Titre copié');
  expect(await L.app.evaluate(({ clipboard }) => clipboard.readText())).toMatch(/ – .*Daft Punk/);
});

test('vitesse de lecture', async () => {
  await rows().first().dblclick();
  await waitPlaying(page, { minPos: 2 });
  await page.getByTestId('speed').click();
  await shot(page, 'speed-menu');
  await page.getByRole('menuitem', { name: '1,5×' }).click();
  await expect(page.getByTestId('speed')).toHaveText('1,5×');
  expect(await store(page, 'window.__opensound.library.getState().settings.playbackRate')).toBe(1.5);
  // La position avance vraiment plus vite
  const a = (await playerState(page))!.position;
  await page.waitForTimeout(4000);
  const b = (await playerState(page))!.position;
  expect(b - a).toBeGreaterThan(5);
  await page.getByTestId('speed').click();
  await page.getByRole('menuitem', { name: /^1×/ }).click();
  await expect(page.getByTestId('speed')).toHaveText('1×');
});

test('playlists intelligentes', async () => {
  const id = (await playerState(page))!.videoId!;
  // Passer les 30 s compte une écoute
  await page.evaluate(() => (window as any).__opensound.player.getState().seek(35));
  await waitFor(() => store(page, `window.__opensound.library.getState().stats['${id}']?.count || 0`), (n) => n === 1, 15_000, 'écoute comptée');

  await go(page, '#/library');
  await expect(page.getByTestId('smart-playlist')).toHaveCount(3);
  await shot(page, 'library-smart');
  await page.getByTestId('smart-playlist').filter({ hasText: 'Les plus écoutés' }).click();
  await expect(page.getByTestId('page-title')).toHaveText('Les plus écoutés');
  await expect(rows()).toHaveCount(1);
  await expect(rows().first()).toHaveAttribute('data-video-id', id);
  await shot(page, 'smart-most-played');

  // Ajoutés récemment : un titre liké
  await page.getByTestId('player-bar').getByRole('button', { name: 'Ajouter aux titres likés' }).click();
  await go(page, '#/smart/recent');
  await expect(rows()).toHaveCount(1);

  // Pas écoutés depuis 30 jours : un vieux titre jamais écouté, pas le titre liké à l'instant
  await page.evaluate(() => {
    const lib = (window as any).__opensound.library;
    const old = { videoId: 'dQw4w9WgXcQ', title: 'Vieux titre', artists: [{ name: 'X' }], addedAt: Date.now() - 60 * 86400000 };
    lib.setState({ liked: [...lib.getState().liked, old] });
  });
  await go(page, '#/smart/forgotten');
  await expect(rows()).toHaveCount(1);
  await expect(rows().first()).toContainText('Vieux titre');

  // Enregistrer comme playlist
  await page.getByTestId('smart-save').click();
  await expect(page).toHaveURL(/#\/my\//);
  await expect(page.getByTestId('page-title')).toHaveText('Pas écoutés depuis 30 jours');
  await expect(rows()).toHaveCount(1);
  await shot(page, 'smart-playlist');
});

test('importer une playlist : YouTube, Spotify, CSV', async () => {
  await go(page, '#/library');
  await page.getByTestId('import-playlist').click();
  await page.getByTestId('import-link').fill('lien bidon');
  await page.getByRole('dialog').getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText("n'est pas une playlist");

  // YouTube : album Random Access Memories
  await page.getByTestId('import-link').fill('https://music.youtube.com/playlist?list=OLAK5uy_kNhM2yaBTOVwrcZJepB1C9P3-n5_Sfy5c');
  await page.getByRole('dialog').getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(page.getByTestId('import-done')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('import-open').click();
  await expect(rows()).toHaveCount(13);
  await expect(page.getByTestId('page-title')).toHaveText('Random Access Memories');

  // Spotify : le même album
  await go(page, '#/library');
  await page.getByTestId('import-playlist').click();
  await page.getByTestId('import-link').fill('https://open.spotify.com/album/4m2880jivSbbyEGAKfITCa');
  await page.getByRole('dialog').getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(page.getByTestId('import-progress')).toBeVisible();
  await expect(page.getByTestId('import-done')).toBeVisible({ timeout: 90_000 });
  await shot(page, 'import-done');
  await page.getByTestId('import-open').click();
  await expect(page.getByTestId('page-title')).toHaveText('Random Access Memories');
  expect(await rows().count()).toBeGreaterThanOrEqual(11);

  // CSV (export Exportify)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-import-'));
  const file = path.join(dir, 'Soirée.csv');
  fs.writeFileSync(file, '"Track Name","Artist Name(s)","Duration (ms)"\n"One More Time","Daft Punk","320000"\n"D.A.N.C.E.","Justice","242000"\n"zzqx introuvable qqzx wwk","personne xqz","1000"\n');
  await go(page, '#/library');
  await page.getByTestId('import-playlist').click();
  await page.getByTestId('import-file').setInputFiles(file);
  await expect(page.getByTestId('import-done')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('import-done')).toContainText('2 titres trouvés sur 3');
  await page.getByText('Introuvable (1)').click();
  await shot(page, 'import-csv-done');
  await page.getByTestId('import-open').click();
  await expect(page.getByTestId('page-title')).toHaveText('Soirée');
  expect(await rows().count()).toBeGreaterThanOrEqual(2);
});

test('nouvelles sorties : vérification et rayon sur l\'accueil', async () => {
  await go(page, `#/artist/${DAFT_PUNK}`);
  await page.getByTestId('follow').click();
  await expect(page.getByTestId('follow')).toHaveText('Abonné');
  await go(page, '#/settings');
  await expect(page.getByTestId('toggle-releases')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('check-releases').click();
  // Premier passage : les sorties sont mémorisées, aucune n'est signalée
  await expect(page.getByTestId('releases-status')).toHaveText('Aucune nouvelle sortie.', { timeout: 30_000 });
  await page.getByTestId('toggle-releases').scrollIntoViewIfNeeded();
  await shot(page, 'settings-releases');
  const known = (await store(page, `window.__opensound.library.getState().releases.known['${DAFT_PUNK}']?.length || 0`)) as number;
  expect(known).toBeGreaterThan(3);

  // Une nouveauté trouvée apparaît sur l'accueil
  await page.evaluate((artistId) => {
    const lib = (window as any).__opensound.library;
    const r = lib.getState().releases;
    lib.getState().setReleases({ ...r, found: [{ id: 'MPREb_K8qWMWVqXGi', kind: 'album', title: 'Album tout neuf', artistId, artistName: 'Daft Punk', year: '2026', foundAt: Date.now() }] });
  }, DAFT_PUNK);
  await go(page, '#/');
  const shelf = page.getByTestId('shelf').filter({ hasText: 'Nouveautés de vos artistes' });
  await expect(shelf).toBeVisible();
  await shot(page, 'home-releases');
  await shelf.getByText('Album tout neuf').click();
  await expect(page).toHaveURL(/#\/album\/MPREb_K8qWMWVqXGi/);

  // Désactivé : plus de rayon
  await go(page, '#/settings');
  await page.getByTestId('toggle-releases').click();
  await go(page, '#/');
  await expect(page.getByTestId('shelf').first()).toBeVisible();
  await expect(page.getByTestId('shelf').filter({ hasText: 'Nouveautés de vos artistes' })).toHaveCount(0);
});
