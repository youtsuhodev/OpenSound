// Enregistre des réponses réelles de YouTube Music pour les tests unitaires des parseurs.
// Usage : npm run build:electron && node scripts/capture-fixtures.cjs
const fs = require('fs');
const path = require('path');
const { YTMusic, SEARCH_PARAMS } = require('../dist-electron/electron/ytmusic.js');

const OUT = path.join(__dirname, '..', 'tests', 'fixtures');
const DROP = /^(trackingParams|clickTrackingParams|loggingContext|accessibility|accessibilityData|loggingDirectives|responseContext|frameworkUpdates|serviceTrackingParams|adSafetyReason)$/;
const strip = (o) => JSON.parse(JSON.stringify(o, (k, v) => (DROP.test(k) ? undefined : v)));

(async () => {
  const y = new YTMusic('fr', 'FR');
  const jobs = {
    search_all: ['search', { query: 'daft punk' }],
    search_songs: ['search', { query: 'get lucky', params: decodeURIComponent(SEARCH_PARAMS.songs) }],
    suggestions: ['music/get_search_suggestions', { input: 'daft p' }],
    album: ['browse', { browseId: 'MPREb_K8qWMWVqXGi' }],
    artist: ['browse', { browseId: 'UCRr1xG_2WIDs18a6cIiCxeA' }],
    playlist: ['browse', { browseId: 'VLRDCLAK5uy_n20FRYQXNt1p1wS55Nj2r14IouO5weaYU' }],
    next: ['next', { videoId: '4D7u5KF7SP8', playlistId: 'RDAMVM4D7u5KF7SP8', isAudioOnly: true, enablePersistentPlaylistPanel: true }],
    home: ['browse', { browseId: 'FEmusic_home' }],
  };
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, [ep, body]] of Object.entries(jobs)) {
    const data = strip(await y.call(ep, body));
    fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(data));
    console.log(name, (JSON.stringify(data).length / 1024).toFixed(0), 'Ko');
  }
})();
