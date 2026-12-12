// Génère les petites icônes PNG du processus principal (zone de notification,
// boutons sous l'aperçu de la barre des tâches Windows) à partir de SVG.
// Usage : npx electron scripts/render-icons.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'resources');
const glyph = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#ffffff">${body}</svg>`;
const ICONS = {
  tray: fs.readFileSync(path.join(root, 'assets', 'icon.svg'), 'utf8'),
  play: glyph('<path d="M7 4.5v15l12.5-7.5z"/>'),
  pause: glyph('<rect x="5.5" y="4" width="4.5" height="16" rx="1"/><rect x="14" y="4" width="4.5" height="16" rx="1"/>'),
  next: glyph('<path d="M4.5 4.5v15l11-7.5z"/><rect x="16.5" y="4.5" width="3" height="15" rx="1"/>'),
  prev: glyph('<path d="M19.5 4.5v15l-11-7.5z"/><rect x="4.5" y="4.5" width="3" height="15" rx="1"/>'),
};

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  fs.mkdirSync(out, { recursive: true });
  const w = new BrowserWindow({ width: 64, height: 64, show: false, frame: false, transparent: true, useContentSize: true, webPreferences: { offscreen: true } });
  for (const [name, svg] of Object.entries(ICONS)) {
    for (const [suffix, size] of [['', 16], ['@2x', 32]]) {
      w.setContentSize(size, size);
      const sized = svg.replace('<svg ', `<svg width="${size}" height="${size}" `);
      const html = `<html><body style="margin:0;background:transparent;overflow:hidden">${sized}</body></html>`;
      await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
      await new Promise((r) => setTimeout(r, 200));
      const img = await w.webContents.capturePage({ x: 0, y: 0, width: size, height: size });
      fs.writeFileSync(path.join(out, `${name}${suffix}.png`), img.resize({ width: size, height: size }).toPNG());
    }
  }
  console.log('icons written to', out);
  app.quit();
});
