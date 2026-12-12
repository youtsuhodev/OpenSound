// Parcours complets dans la vraie application (réseau requis).
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { go, launch, playerState, search, shot, store, waitFor, waitPlaying, type Launched } from './app';

test.describe.configure({ mode: 'serial' });

let L: Launched;
let page: Page;
const state = () => playerState(page);
const rows = () => page.locator('[data-testid="track-row"]');
const toast = () => page.locator('[data-testid="toast"]').last();
const bar = () => page.getByTestId('player-bar');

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

test('accueil : rayons YouTube Music et salutation', async () => {
  await go(page, '#/');
  await expect(page.locator('h1').first()).toHaveText(/Bonjour|Bonsoir|Bon après-midi|Bonne nuit/);
  await expect(page.locator('[data-testid="shelf"]').first()).toBeVisible({ timeout: 30_000 });
  expect(await page.locator('[data-testid="shelf"]').count()).toBeGreaterThan(2);
  expect(await page.locator('[data-testid="media-card"]').count()).toBeGreaterThan(10);
  await shot(page, 'e2e-01-home');
});

test('recherche : suggestions, meilleur résultat et filtres', async () => {
  const input = page.getByTestId('search-input');
  await input.click();
  await input.pressSequentially('stroma', { delay: 60 });
  await expect(page.getByTestId('suggestions')).toBeVisible();
  await page.getByTestId('suggestions').getByRole('option').first().click();
  await expect(page).toHaveURL(/#\/search\?q=stroma/i);
  await expect(page.getByTestId('top-result')).toBeVisible();
  await shot(page, 'e2e-02-search');

  for (const [f, sel] of [
    ['songs', '[data-testid="track-row"]'],
    ['albums', '[data-testid="media-card"][data-kind="album"], [data-testid="media-card"][data-kind="single"]'],
    ['artists', '[data-testid="media-card"][data-kind="artist"]'],
    ['playlists', '[data-testid="media-card"][data-kind="playlist"]'],
    ['videos', '[data-testid="track-row"]'],
  ] as const) {
    await page.getByTestId(`filter-${f}`).click();
    await expect(page.getByTestId(`filter-${f}`)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator(sel).first()).toBeVisible();
  }
  await page.getByTestId('filter-all').click();
  await expect(page.getByTestId('top-result')).toBeVisible();

  // Page de recherche sans requête
  await go(page, '#/search');
  await expect(page.getByText('Que voulez-vous écouter ?')).toBeVisible();
  // Le chiffre d'une ligne qui n'est pas en cours n'est pas coloré
  await search(page, 'stromae', 'songs');
  const colors = await rows().evaluateAll((r) => r.slice(0, 6).map((x) => getComputedStyle(x.querySelector('span')!).color));
  expect(new Set(colors).size).toBe(1);
});

test('lecture : lancer, pause, reprise, avance, volume, muet', async () => {
  await search(page, 'daft punk get lucky', 'songs');
  const firstId = await rows().first().getAttribute('data-video-id');
  await rows().first().dblclick();
  const s = await waitPlaying(page, { minPos: 2, videoId: firstId! });
  expect(s.duration).toBeGreaterThan(100);
  await expect(page.getByTestId('now-title')).toHaveText(/Lucky/i);
  await expect(page.getByTestId('right-panel')).toBeVisible();
  // Le lecteur YouTube est visible et fait au moins 200 px (conditions YouTube)
  const box = await page.getByTestId('video-host').boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(200);
  expect(box!.width).toBeGreaterThanOrEqual(200);

  await page.getByTestId('play-toggle').click();
  await waitFor(state, (x) => !x!.isPlaying, 10_000, 'pause');
  const p1 = (await state())!.position;
  await page.waitForTimeout(1500);
  expect(Math.abs((await state())!.position - p1)).toBeLessThan(0.6);

  await page.getByTestId('play-toggle').click();
  await waitPlaying(page, { minPos: p1 + 0.5 });

  // Flèche droite : +10 s
  const before = (await state())!.position;
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await page.keyboard.press('ArrowRight');
  await waitFor(state, (x) => x!.position >= before + 8, 10_000, 'avance de 10 s');

  // Barre de progression : aller à 60 s
  await page.getByLabel('Position dans le titre').fill('60');
  await page.getByLabel('Position dans le titre').dispatchEvent('mouseup');
  await waitFor(state, (x) => x!.position >= 59 && x!.position < 70, 10_000, 'saut à 60 s');

  await page.getByLabel('Volume', { exact: true }).fill('0.3');
  await waitFor(state, (x) => Math.abs(x!.volume - 0.3) < 0.01, 5_000, 'volume');
  // Ce que le lecteur YouTube fait vraiment de l'élément <video>
  const video = async () => {
    const fr = page.frames().find((f) => f.url().includes('youtube.com/embed'));
    return fr!.evaluate(() => { const v = document.querySelector('video')!; return { muted: v.muted, volume: v.volume }; });
  };
  await bar().getByRole('button', { name: 'Couper le son', exact: true }).click();
  expect((await state())!.muted).toBe(true);
  await expect.poll(async () => (await video()).muted).toBe(true);
  await bar().getByRole('button', { name: 'Réactiver le son', exact: true }).click();
  expect((await state())!.muted).toBe(false);
  await expect.poll(async () => (await video()).muted).toBe(false);
  // Volume à 0 : silence complet (YouTube garde sinon un filet de son)
  await page.getByLabel('Volume', { exact: true }).fill('0');
  await expect.poll(async () => (await video()).muted || (await video()).volume === 0).toBe(true);
  await page.getByLabel('Volume', { exact: true }).fill('0.8');
  await expect.poll(async () => (await video()).muted).toBe(false);
  await shot(page, 'e2e-03-playing');
});

test('suivant, précédent, aléatoire et répétition', async () => {
  const s0 = (await state())!;
  await bar().getByRole('button', { name: 'Suivant', exact: true }).click();
  const s1 = await waitPlaying(page, { minPos: 1 });
  expect(s1.index).toBe(s0.index + 1);
  expect(s1.videoId).not.toBe(s0.videoId);

  // Précédent après 3 s : retour au début du titre
  await waitPlaying(page, { minPos: 4 });
  await bar().getByRole('button', { name: 'Précédent', exact: true }).click();
  await waitFor(state, (x) => x!.position < 3 && x!.index === s1.index, 10_000, 'retour au début');
  // Précédent tout de suite : titre précédent
  await bar().getByRole('button', { name: 'Précédent', exact: true }).click();
  await waitFor(state, (x) => x!.index === s0.index, 10_000, 'titre précédent');
  await waitPlaying(page, { videoId: s0.videoId });

  const before = (await state())!;
  await bar().getByRole('button', { name: 'Activer la lecture aléatoire', exact: true }).click();
  const sh = (await state())!;
  expect(sh.shuffle).toBe(true);
  expect(sh.videoId).toBe(before.videoId);
  expect(sh.index).toBe(0);
  expect(sh.queueLength).toBe(before.queueLength);
  await bar().getByRole('button', { name: 'Désactiver la lecture aléatoire', exact: true }).click();
  expect((await state())!.shuffle).toBe(false);
  expect((await state())!.index).toBe(before.index);

  await bar().getByRole('button', { name: 'Répéter la file', exact: true }).click();
  expect((await state())!.repeat).toBe('all');
  await bar().getByRole('button', { name: 'Répéter le titre', exact: true }).click();
  expect((await state())!.repeat).toBe('one');
  await bar().getByRole('button', { name: 'Ne plus répéter', exact: true }).click();
  expect((await state())!.repeat).toBe('off');
});

test("file d'attente : lire ensuite, ajouter, sauter, retirer, vider", async () => {
  const queue = page.getByTestId('queue');
  await page.getByRole('tab', { name: "File d'attente" }).click();
  await expect(queue).toBeVisible();
  const start = (await state())!;

  await search(page, 'stromae papaoutai', 'songs');
  const target = rows().nth(0);
  const nextId = await target.getAttribute('data-video-id');
  await target.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Lire ensuite' }).click();
  await expect(toast()).toContainText('sera lu ensuite');
  expect(await store(page, `window.__opensound.player.getState().queue[window.__opensound.player.getState().index + 1].videoId`)).toBe(nextId);

  const addId = await rows().nth(1).getAttribute('data-video-id');
  await rows().nth(1).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Ajouter à la file' }).click();
  expect(await store(page, `window.__opensound.player.getState().queue.at(-1).videoId`)).toBe(addId);
  expect((await state())!.queueLength).toBe(start.queueLength + 2);

  // Clic sur un élément « À suivre » : on saute dessus
  await queue.getByTestId('queue-item').nth(1).getByRole('button', { name: /^Lire / }).click();
  await waitPlaying(page, { videoId: nextId! });

  // Retirer un élément
  const n = await queue.getByTestId('queue-item').count();
  await queue.getByTestId('queue-item').nth(1).hover();
  await queue.getByTestId('queue-item').nth(1).getByRole('button', { name: /Retirer/ }).click();
  await expect(queue.getByTestId('queue-item')).toHaveCount(n - 1);

  await waitFor(() => store(page, 'window.__opensound.player.getState().radioLoading'), (v) => v === false, 20_000, 'radio chargée');
  await queue.getByRole('button', { name: 'Vider' }).click();
  await expect(queue.getByTestId('queue-item')).toHaveCount(1);
});

test('fin de titre : lecture automatique (radio) puis répétition du titre', async () => {
  const before = (await state())!;
  // Aller à 4 s de la fin
  await store(page, `window.__opensound.player.getState().seek(window.__opensound.player.getState().duration - 4)`);
  const after = (await waitFor(state, (x) => x!.index === before.index + 1 && x!.isPlaying, 40_000, 'titre suivant automatique'))!;
  expect(after.queueLength).toBeGreaterThan(before.index + 4);
  expect(after.videoId).not.toBe(before.videoId);

  await bar().getByRole('button', { name: 'Répéter la file', exact: true }).click();
  await bar().getByRole('button', { name: 'Répéter le titre', exact: true }).click();
  const one = await waitPlaying(page, { minPos: 2 });
  await store(page, `window.__opensound.player.getState().seek(window.__opensound.player.getState().duration - 3)`);
  await page.waitForTimeout(6000);
  const again = await waitPlaying(page, { minPos: 0.5 });
  expect(again.index).toBe(one.index);
  expect(again.position).toBeLessThan(15);
  await bar().getByRole('button', { name: 'Ne plus répéter', exact: true }).click();
});

test('titres likés', async () => {
  const title = await page.getByTestId('now-title').textContent();
  await page.getByTestId('player-bar').getByRole('button', { name: 'Ajouter aux titres likés' }).click();
  await expect(toast()).toContainText('Ajouté aux titres likés');
  await expect(page.getByRole('link', { name: /Titres likés/ })).toContainText('1 titre');
  await go(page, '#/liked');
  await expect(rows()).toHaveCount(1);
  await expect(rows().first()).toContainText(title!.trim());
  await rows().first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Retirer des titres likés' }).first().click();
  await expect(page.getByText("Aucun titre liké pour l'instant")).toBeVisible();
  // On en remet deux pour la suite
  await search(page, 'daft punk one more time', 'songs');
  for (const i of [0, 1]) {
    await rows().nth(i).hover();
    await rows().nth(i).getByRole('button', { name: 'Ajouter aux titres likés' }).click();
  }
  expect(await store(page, 'window.__opensound.library.getState().liked.length')).toBe(2);
});

test('playlists personnelles : créer, renommer, ajouter, réordonner, retirer, supprimer', async () => {
  await page.getByRole('button', { name: 'Créer une playlist' }).click();
  await expect(page).toHaveURL(/#\/my\//);
  await page.getByTestId('edit-playlist').click();
  await page.getByLabel('Nom de la playlist', { exact: true }).fill('Road trip');
  await page.getByLabel('Description', { exact: true }).fill('Pour la route');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByTestId('page-title')).toHaveText('Road trip');
  await expect(page.getByTestId('sidebar-playlist').filter({ hasText: 'Road trip' })).toBeVisible();

  await search(page, 'angèle balance ton quoi', 'songs');
  const ids: string[] = [];
  for (const i of [0, 1, 2]) {
    ids.push((await rows().nth(i).getAttribute('data-video-id'))!);
    await rows().nth(i).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Ajouter à une playlist…' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Road trip/ }).click();
    await expect(toast()).toContainText('Road trip');
  }
  // Doublon refusé
  await rows().nth(0).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Ajouter à une playlist…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Road trip/ }).click();
  await expect(toast()).toContainText('Déjà dans');

  // Nouvelle playlist depuis la fenêtre
  await rows().nth(3).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Ajouter à une playlist…' }).click();
  await page.getByLabel('Nom de la nouvelle playlist').fill('Chill');
  await page.getByRole('dialog').getByRole('button', { name: 'Créer' }).click();
  await expect(page.getByTestId('sidebar-playlist').filter({ hasText: 'Chill' })).toBeVisible();

  await page.getByTestId('sidebar-playlist').filter({ hasText: 'Road trip' }).click();
  await expect(rows()).toHaveCount(3);
  expect(await rows().evaluateAll((r) => r.map((x) => x.getAttribute('data-video-id')))).toEqual(ids);

  await rows().nth(0).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Descendre' }).click();
  expect(await rows().evaluateAll((r) => r.map((x) => x.getAttribute('data-video-id')))).toEqual([ids[1], ids[0], ids[2]]);

  await rows().nth(2).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Retirer de cette playlist' }).click();
  await expect(rows()).toHaveCount(2);

  await page.getByTestId('collection-play').click();
  await waitPlaying(page, { videoId: ids[1] });

  await page.getByTestId('sidebar-playlist').filter({ hasText: 'Chill' }).click();
  await page.getByTestId('delete-playlist').click();
  await expect(page).toHaveURL(/#\/library/);
  await expect(page.getByTestId('sidebar-playlist').filter({ hasText: 'Chill' })).toHaveCount(0);
});

test('album : lecture, aléatoire, enregistrement dans la bibliothèque', async () => {
  await go(page, '#/album/MPREb_K8qWMWVqXGi');
  await expect(page.getByTestId('page-title')).toHaveText('Random Access Memories');
  await expect(rows()).toHaveCount(13);
  await page.getByTestId('collection-play').click();
  await waitPlaying(page, { videoId: (await rows().first().getAttribute('data-video-id'))! });
  expect((await state())!.queueLength).toBe(13);
  // Le bouton devient « pause »
  await page.getByTestId('collection-play').click();
  await waitFor(state, (x) => !x!.isPlaying, 10_000, 'pause depuis la page album');
  await page.getByTestId('collection-shuffle').click();
  await waitPlaying(page);
  expect((await state())!.shuffle).toBe(true);
  await bar().getByRole('button', { name: 'Désactiver la lecture aléatoire', exact: true }).click();

  await page.getByTestId('save-collection').click();
  await expect(toast()).toContainText('Album enregistré');
  await go(page, '#/library');
  await page.getByTestId('lib-tab-albums').click();
  await expect(page.getByTestId('media-card').filter({ hasText: 'Random Access Memories' })).toBeVisible();
  await page.getByTestId('media-card').filter({ hasText: 'Random Access Memories' }).click();
  await expect(page).toHaveURL(/#\/album\/MPREb_K8qWMWVqXGi/);
});

test('artiste : titres populaires, radio, abonnement, « tout afficher »', async () => {
  await go(page, '#/artist/UCRr1xG_2WIDs18a6cIiCxeA');
  await expect(page.getByTestId('page-title')).toHaveText('Daft Punk');
  expect(await rows().count()).toBeGreaterThanOrEqual(5);
  await page.getByRole('button', { name: 'Radio' }).click();
  await waitPlaying(page);
  expect((await state())!.queueLength).toBeGreaterThan(10);

  await page.getByTestId('follow').click();
  await expect(page.getByTestId('follow')).toHaveText('Abonné');
  await go(page, '#/library');
  await page.getByTestId('lib-tab-artists').click();
  await expect(page.getByTestId('media-card').filter({ hasText: 'Daft Punk' })).toBeVisible();

  await go(page, '#/artist/UCRr1xG_2WIDs18a6cIiCxeA');
  await expect(page.getByTestId('shelf').first()).toBeVisible();
  // « Tout afficher » des albums : page discographie
  await page.getByTestId('shelf').filter({ hasText: 'Albums' }).getByRole('link', { name: 'Tout afficher' }).click();
  await expect(page.getByTestId('page-title')).toHaveText('Albums');
  expect(await page.locator('[data-testid="media-card"][data-kind="album"]').count()).toBeGreaterThan(5);
  // Retour arrière
  await page.getByRole('button', { name: 'Page précédente' }).click();
  await expect(page.getByTestId('page-title')).toHaveText('Daft Punk');
});

test('playlist YouTube Music : lecture et enregistrement', async () => {
  await go(page, '#/playlist/VLRDCLAK5uy_n20FRYQXNt1p1wS55Nj2r14IouO5weaYU');
  await expect(page.getByTestId('page-title')).toHaveText('Presenting Daft Punk');
  expect(await rows().count()).toBeGreaterThan(20);
  await page.getByTestId('save-collection').click();
  await expect(toast()).toContainText('Playlist enregistrée');
  await rows().nth(2).dblclick();
  await waitPlaying(page, { videoId: (await rows().nth(2).getAttribute('data-video-id'))! });
  await go(page, '#/library');
  await expect(page.getByTestId('media-card').filter({ hasText: 'Presenting Daft Punk' })).toBeVisible();
});

test('paroles synchronisées : défilement et clic pour sauter', async () => {
  await search(page, 'daft punk get lucky radio edit', 'songs');
  await rows().first().dblclick();
  await waitPlaying(page, { minPos: 1 });
  await page.getByRole('tab', { name: 'Paroles' }).click();
  const lyrics = page.getByTestId('lyrics');
  await expect(lyrics).toBeVisible({ timeout: 20_000 });
  const lines = lyrics.locator('[data-line]');
  expect(await lines.count()).toBeGreaterThan(10);
  await store(page, 'window.__opensound.player.getState().seek(70)');
  await expect(lyrics.locator('.text-fg[data-line]')).toHaveCount(1, { timeout: 10_000 });
  // Clic sur une ligne : le lecteur y saute
  const line = lines.nth(Math.min(15, (await lines.count()) - 1));
  const target = Number(await line.getAttribute('data-time'));
  await line.click();
  await waitFor(state, (x) => x!.position >= target - 1 && x!.position < target + 6, 10_000, `saut à la ligne (${target} s)`);
  await shot(page, 'e2e-04-lyrics');
  await page.getByRole('tab', { name: "File d'attente" }).click();
});

test('vue lecture plein écran', async () => {
  await bar().getByRole('button', { name: 'Vue lecture', exact: true }).click();
  await expect(page.getByTestId('now-playing')).toBeVisible();
  await page.waitForTimeout(500);
  const big = await page.getByTestId('video-host').boundingBox();
  expect(big!.width).toBeGreaterThan(450);
  await shot(page, 'e2e-05-fullscreen');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('now-playing')).toHaveCount(0);
  await page.waitForTimeout(500);
  const small = await page.getByTestId('video-host').boundingBox();
  expect(small!.width).toBeLessThan(340);
  expect(small!.height).toBeGreaterThanOrEqual(200);
  expect((await state())!.isPlaying).toBe(true);
});

test('raccourcis clavier et touches multimédia', async () => {
  // Sous Playwright, YouTube coupe le flux vers 45 s : on repart du début du titre.
  await store(page, 'window.__opensound.player.getState().seek(0)');
  await waitPlaying(page);
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await page.keyboard.press('Space');
  await waitFor(state, (x) => !x!.isPlaying, 8_000, 'espace = pause');
  await page.keyboard.press('Space');
  await waitPlaying(page);

  // Contrôles média du système (touches multimédia, casque, panneau média)
  const session = () =>
    store(page, '({ title: navigator.mediaSession.metadata?.title, artist: navigator.mediaSession.metadata?.artist, state: navigator.mediaSession.playbackState })') as Promise<{ title?: string; artist?: string; state: string }>;
  const cur = (await state())!;
  await waitFor(session, (x) => x.title === cur.title && x.state === 'playing', 5_000, 'infos dans le panneau média');
  const send = (a: string) => store(page, `window.__opensound.mediaAction('${a}')`);
  await send('pause');
  await waitFor(state, (x) => !x!.isPlaying, 8_000, 'pause depuis le système');
  expect((await session()).state).toBe('paused');
  await send('play');
  await waitPlaying(page);
  const i = (await state())!.index;
  await send('nexttrack');
  await waitFor(state, (x) => x!.index === i + 1, 10_000, 'suivant depuis le système');
  await waitPlaying(page);
  const next = (await state())!;
  await waitFor(session, (x) => x.title === next.title, 5_000, 'panneau média mis à jour');
});

test('vidéo non intégrable : une autre version est cherchée automatiquement', async () => {
  const before = (await state())!;
  await store(page, 'window.__opensound.player.getState().handleError(150)');
  const after = (await waitFor(state, (x) => x!.videoId !== before.videoId, 20_000, 'remplacement'))!;
  // Soit une autre version du même titre (même position), soit le titre suivant
  expect(after.index === before.index || after.index === before.index + 1).toBe(true);
  await waitPlaying(page);
});

test('mini-lecteur et fermeture dans la zone de notification', async () => {
  await waitPlaying(page);
  await page.getByRole('button', { name: 'Mini-lecteur' }).click();
  const mini = await L.app.waitForEvent('window');
  await expect(mini.getByTestId('mini-title')).toHaveText((await state())!.title!);
  await mini.getByTestId('mini-toggle').click();
  await waitFor(state, (x) => !x!.isPlaying, 8_000, 'pause depuis le mini-lecteur');
  await mini.getByTestId('mini-toggle').click();
  await waitPlaying(page);
  await mini.getByTestId('mini-close').click();
  await expect.poll(() => L.app.windows().length).toBe(1);

  // Fermer la fenêtre la cache seulement : la musique continue.
  const visible = () => L.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible());
  await L.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await expect.poll(visible).toBe(false);
  const pos = (await state())!.position;
  await waitFor(state, (x) => x!.isPlaying && x!.position > pos + 1, 10_000, 'lecture fenêtre cachée');
  await L.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].show());
  await expect.poll(visible).toBe(true);
});

test('réglages : lecture automatique, langue, Discord', async () => {
  await go(page, '#/settings');
  await page.getByTestId('toggle-autoplay').click();
  await expect(page.getByTestId('toggle-autoplay')).toHaveAttribute('aria-checked', 'false');
  await page.getByLabel('Langue et pays').selectOption('en-US');
  await page.getByTestId('toggle-discord').click();
  await page.getByTestId('toggle-discord').click();
  await page.getByLabel('Langue et pays').selectOption('fr-FR');
  await expect(page.getByLabel('Langue et pays')).toHaveValue('fr-FR');
  await shot(page, 'e2e-06-settings');
});

test('export puis import de la bibliothèque', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'os-export-')), 'sauvegarde.json');
  await L.app.evaluate(({ dialog }, f) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath: f })) as never;
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [f] })) as never;
  }, file);
  await go(page, '#/settings');
  await page.getByRole('button', { name: 'Exporter ma bibliothèque' }).click();
  await expect(toast()).toContainText('Sauvegarde enregistrée');
  const saved = JSON.parse(fs.readFileSync(file, 'utf-8'));
  expect(saved.liked).toHaveLength(2);
  expect(saved.playlists.map((p: { name: string }) => p.name)).toContain('Road trip');

  await store(page, 'window.__opensound.library.setState({ liked: [] })');
  expect(await store(page, 'window.__opensound.library.getState().liked.length')).toBe(0);
  await page.getByRole('button', { name: 'Importer une sauvegarde' }).click();
  await expect(toast()).toContainText('Bibliothèque importée');
  expect(await store(page, 'window.__opensound.library.getState().liked.length')).toBe(2);
});

test("historique et reprise depuis l'accueil", async () => {
  await go(page, '#/library');
  await page.getByTestId('lib-tab-history').click();
  expect(await rows().count()).toBeGreaterThan(3);
  await go(page, '#/');
  await expect(page.getByTestId('tile-recent').first()).toBeVisible();
  await expect(page.getByTestId('tile-liked')).toBeVisible();
});

test('persistance après redémarrage', async () => {
  const before = (await state())!;
  await page.waitForTimeout(6000); // laisser passer une sauvegarde de position
  const lib = await store(page, `(() => { const s = window.__opensound.library.getState(); return { liked: s.liked.length, playlists: s.playlists.map(p => p.name + ':' + p.tracks.length), saved: s.saved.length, artists: s.artists.length, autoplay: s.settings.autoplay }; })()`);
  await L.app.close();

  L = await launch(L.dataDir);
  page = L.page;
  page.on('dialog', (d) => d.accept());
  const lib2 = await store(page, `(() => { const s = window.__opensound.library.getState(); return { liked: s.liked.length, playlists: s.playlists.map(p => p.name + ':' + p.tracks.length), saved: s.saved.length, artists: s.artists.length, autoplay: s.settings.autoplay }; })()`);
  expect(lib2).toEqual(lib);
  expect((lib2 as { autoplay: boolean }).autoplay).toBe(false);

  const s = (await waitFor(state, (x) => !!x?.videoId, 20_000, 'file restaurée'))!;
  expect(s.videoId).toBe(before.videoId);
  expect(s.queueLength).toBe(before.queueLength);
  expect(s.isPlaying).toBe(false);
  expect(Math.abs(s.volume - 0.8)).toBeLessThan(0.01);
  // Reprendre la lecture là où on s'était arrêté
  await page.getByTestId('play-toggle').click();
  const resumed = await waitPlaying(page, { minPos: 1 });
  expect(resumed.position).toBeGreaterThan(Math.max(0, before.position - 10));
  await expect(page.getByTestId('sidebar-playlist').filter({ hasText: 'Road trip' })).toBeVisible();
  await shot(page, 'e2e-07-restored');
});
