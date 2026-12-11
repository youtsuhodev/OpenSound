// Banc d'essai de la lecture SANS outil d'automatisation.
// Playwright active navigator.webdriver, et YouTube coupe alors les flux au bout
// d'environ 45 s : la lecture longue, les sauts et l'enchaînement se vérifient
// donc ici, l'app étant lancée normalement et pilotée par de simples scripts.
// Usage : npm run test:playback
const fs = require('fs');
const os = require('os');
const path = require('path');
const { app } = require('electron');

process.env.OPENSOUND_USER_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'opensound-playback-'));

const SCENARIO = `
(async () => {
  const P = window.__opensound.player;
  const L = window.__opensound.library;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const st = () => P.getState();
  const results = [];
  const check = (name, ok, info) => { results.push({ name, ok: !!ok, info }); console.log('[playback] ' + (ok ? 'OK  ' : 'ECHEC') + ' ' + name + (info ? ' — ' + info : '')); };
  const waitFor = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await sleep(250); } return false; };
  const progressing = async (ms = 3000) => { const a = st().position; await sleep(ms); return st().isPlaying && st().position > a + ms / 1000 * 0.6; };

  check('pas de signal webdriver', navigator.webdriver === false, String(navigator.webdriver));
  L.getState().updateSettings({ autoplay: true });
  const tracks = [
    { videoId: 'Rgrt_8mXrK8', title: 'Get Lucky (Radio Edit)', artists: [{ name: 'Daft Punk' }] },
    { videoId: 'IluRBvnYMoY', title: 'Give Life Back to Music', artists: [{ name: 'Daft Punk' }] },
    { videoId: 'khnokW3Mw24', title: 'Instant Crush', artists: [{ name: 'Daft Punk' }] },
  ];
  P.getState().playTracks(tracks, 0);
  check('démarrage', await waitFor(() => st().isPlaying && st().position > 1, 30000), st().position.toFixed(1) + ' s');

  // 1. Lecture continue au-delà de 45 s
  await waitFor(() => st().position > 55, 70000);
  check('lecture continue au-delà de 55 s', st().position > 55 && st().index === 0, st().position.toFixed(1) + ' s');

  // 2. Saut en avant hors de la zone déjà chargée
  P.getState().seek(150);
  await sleep(1500);
  check('saut à 150 s puis lecture', (await progressing()) && st().position >= 150 && st().position < 165, st().position.toFixed(1) + ' s');

  // 3. Deux sauts rapprochés (clic dans les paroles)
  P.getState().seek(70); await sleep(300); P.getState().seek(95);
  await sleep(1500);
  check('deux sauts rapprochés', (await progressing()) && st().position >= 95 && st().position < 110, st().position.toFixed(1) + ' s');

  // 4. Pause / reprise
  P.getState().toggle(); await sleep(1500);
  const paused = st().position; await sleep(2000);
  check('pause', !st().isPlaying && Math.abs(st().position - paused) < 0.5);
  P.getState().toggle();
  check('reprise', await waitFor(() => st().isPlaying && st().position > paused + 1, 15000));

  // 5. Fin de titre : enchaînement automatique
  P.getState().seek(st().duration - 4);
  check('fin de titre → titre suivant', await waitFor(() => st().index === 1 && st().isPlaying && st().position > 1, 40000), 'index ' + st().index);

  // 6. Répéter un titre
  P.setState({ repeat: 'one' });
  await sleep(2000);
  P.getState().seek(st().duration - 4);
  await sleep(8000);
  check('répétition du titre', st().index === 1 && st().isPlaying && st().position < 20, 'index ' + st().index + ', ' + st().position.toFixed(1) + ' s');
  P.setState({ repeat: 'off' });

  // 7. Suivant / précédent
  P.getState().next(false);
  check('bouton suivant', await waitFor(() => st().index === 2 && st().isPlaying && st().position > 1, 30000));
  P.getState().prev();
  await sleep(500);
  check('précédent < 3 s = titre précédent', await waitFor(() => st().index === 1 && st().isPlaying, 30000), 'index ' + st().index);

  // 8. Fin de file : radio automatique
  P.getState().jumpTo(2);
  await waitFor(() => st().index === 2 && st().isPlaying && st().position > 1, 30000);
  await waitFor(() => !st().radioLoading && st().queue.length > 3, 20000);
  P.getState().seek(st().duration - 4);
  check('fin de file → radio', await waitFor(() => st().index === 3 && st().isPlaying && st().position > 1, 40000), st().queue.length + ' titres');

  // 9. Une minute complète sur le titre de la radio
  const before = st().position;
  await sleep(60000);
  check('une minute de radio sans coupure', st().index === 3 && st().position > before + 50, st().position.toFixed(1) + ' s');

  return results;
})()`;

app.on('browser-window-created', (_e, win) => {
  win.webContents.on('console-message', (e) => {
    if (e.message.startsWith('[playback]') || (process.env.VERBOSE && e.message.startsWith('[yt]'))) console.log(e.message);
  });
  win.webContents.once('did-finish-load', async () => {
    await new Promise((r) => setTimeout(r, 4000));
    let code = 1;
    try {
      const results = await win.webContents.executeJavaScript(SCENARIO);
      const failed = results.filter((r) => !r.ok);
      console.log(`\n${results.length - failed.length}/${results.length} vérifications réussies`);
      code = failed.length ? 1 : 0;
    } catch (e) {
      console.error('Erreur du scénario :', e);
    }
    app.exit(code);
  });
});

require(path.join(__dirname, '..', '..', 'dist-electron', 'electron', 'main.js'));
