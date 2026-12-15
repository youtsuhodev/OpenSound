<div align="center">

[![Downloads](https://img.shields.io/github/downloads/youtsuhodev/OpenSound/total?label=downloads&color=2ea44f)](https://github.com/youtsuhodev/OpenSound/releases)
[![Latest release](https://img.shields.io/github/v/release/youtsuhodev/OpenSound?sort=semver&label=release)](https://github.com/youtsuhodev/OpenSound/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/youtsuhodev/OpenSound/ci.yml?branch=main&label=CI)](https://github.com/youtsuhodev/OpenSound/actions/workflows/ci.yml)
[![Platforms](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-informational)](https://github.com/youtsuhodev/OpenSound/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Stars](https://img.shields.io/github/stars/youtsuhodev/OpenSound?style=flat&color=yellow)](https://github.com/youtsuhodev/OpenSound/stargazers)

<img src="assets/icon.svg" width="88" alt="OpenSound logo" />

# OpenSound

**A clean, fast, open-source desktop music player built on the YouTube Music catalog.**

Search anything, build playlists, follow synced lyrics, and let the radio take over when your queue runs out. No account needed.

[Features](#-features) · [Getting started](#-getting-started) · [How it works](#-how-it-works) · [Contributing](#-contributing)

![Artist page with synced lyrics](docs/screenshots/lyrics.png)

</div>

## ✨ Features

- **The whole YouTube Music catalog**: songs, albums, artists, playlists and music videos, with live search suggestions (`Ctrl+K`) and a "top result" card.
- **Your library, stored locally**: liked songs, custom playlists (rename, reorder, drag and drop), saved albums and playlists, followed artists, and listening history.
- **Smart playlists** that update themselves: *Most played*, *Recently added* and *Not played in 30 days*. Save any of them as a regular playlist.
- **Import playlists** from a Spotify link (first 100 songs), a YouTube or YouTube Music playlist, or a CSV file (Exportify, Soundiiz, TuneMyMusic…). Each song is matched in the YouTube Music catalog, and the ones that can't be found are listed.
- **New releases from the artists you follow**: OpenSound checks at startup, then every 12 hours, sends a notification and shows them at the top of the home page.
- **A real queue**: play next, add to queue, drag to reorder, shuffle, repeat one or all. When the queue ends, an endless radio picks up from the last song.
- **Synced lyrics** (via [LRCLIB](https://lrclib.net)) that scroll with the music. Click a line to jump to it.
- **Playback speed** from 0.75× to 1.5×, kept between songs.
- **Share a song**: copy its YouTube Music link, or "Title – Artist", from any song's menu.
- **Full-screen "now playing" view** for when the music is the only thing that matters.
- **Picks up where you left off**: queue, track and position are restored on restart.
- **Keyboard first**: `Space`, `Ctrl+←/→` (previous/next track), `Ctrl+↑/↓` (volume), `←/→` (back or forward 10 s). Hardware media keys work too.
- **Keeps playing in the background**: closing the window leaves OpenSound in the notification area (menu bar on macOS), with play/pause, next, previous and quit in its right-click menu. Can be turned off in Settings.
- **Mini player**: a small always-on-top window with the cover, the controls and a progress bar.
- **Windows taskbar buttons**: previous, play/pause and next under the window preview.
- **System media controls**: the current song, artist, album and cover show up in the Windows media panel, the macOS Control Center and Linux media widgets (MPRIS). Play/pause, next, previous and seeking work from there, from Bluetooth headphones and from your keyboard's media keys.
- **Self-healing playback**: if a track can't be embedded, OpenSound finds another version of the same song. If playback stalls, it recovers on its own.
- **Backup and restore** your whole library as a single JSON file.
- **Discord Rich Presence**, if you want it.
- **English and French interface**, following your system language or picked in Settings.
- **Automatic updates**: on Windows and Linux (AppImage), new versions download in the background and install on restart. On macOS and with the `.deb` package, OpenSound tells you when a new version is out.

<table>
  <tr>
    <td><img src="docs/screenshots/home.png" alt="Home" /></td>
    <td><img src="docs/screenshots/search.png" alt="Search" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Home: YouTube Music shelves</sub></td>
    <td align="center"><sub>Search with filters</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/now-playing.png" alt="Now playing" /></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><sub>Full-screen now playing view</sub></td>
  </tr>
</table>

## 🚀 Getting started

**Download** the installer for Windows, macOS or Linux from the [latest release](https://github.com/youtsuhodev/OpenSound/releases/latest).

Or build it yourself. You need [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/youtsuhodev/OpenSound.git
cd OpenSound
npm install
npm start
```

| Command | What it does |
|---|---|
| `npm start` | Build and launch the app |
| `npm run dev` | Development mode with hot reload for the UI |
| `npm run pack` | Build a standalone app in `release/` |
| `npx electron-builder` | Build an installer for your OS in `release/` (after `npm run build`) |

Your data lives in a single `library.json` file in the app's user data folder: `%APPDATA%/opensound` on Windows. It is written atomically with a `.bak` copy. The **Settings → Open data folder** button takes you straight there.

When run from source (`npm start`, `npm run dev`), OpenSound uses a separate `%APPDATA%/opensound-dev` folder instead, so it can run next to the installed app without touching your real library. On the first run it starts with a copy of the installed app's library.

## 🧠 How it works

OpenSound is an **Electron 45 + React 19 + Tailwind 4 + Zustand** app, written in TypeScript from end to end.

```
electron/
  ytmusic.ts     YouTube Music web API client (search, home, albums, artists, playlists, radio)
  ytm-parse.ts   Pure parsers for the API responses, unit-tested against recorded fixtures
  lyrics.ts      LRCLIB client and LRC parser
  library.ts     Local library store (debounced, atomic writes and backups)
  main.ts        Window, local UI server, IPC, media keys, Discord
src/
  lib/ytplayer.ts    Controller for the official YouTube IFrame player
  store/player.ts    Queue, playback state machine, auto radio, stall recovery
  pages/, components/  The UI
shared/types.ts  Types shared by the main process and the UI
```

Audio plays through the **official embedded YouTube player**. Nothing is downloaded or ripped. That is also why:

- the UI is served from `http://localhost`: YouTube refuses to embed most music videos on pages without a proper web origin;
- the video stays visible in the side panel, as the embed rules require;
- YouTube's own ads can show up in the player.

## 🧪 Tests

The project is covered at every level:

```bash
npm test               # unit tests: parsers, queue logic, lyrics, library
npm run test:live      # live tests against YouTube Music
npm run test:e2e       # 19 end-to-end scenarios driving the real app (Playwright)
npm run test:playback  # long-playback bench: seeking, track transitions, repeat, radio
npm run test:all       # everything, in order
```

> When the browser is driven by Playwright, YouTube cuts streams after about 45 seconds. End-to-end scenarios therefore stay under that limit, and `test:playback` checks long playback in a normally launched app.

## 🤝 Contributing

**Pull requests are very welcome!** Whether it's a typo, a bug fix or a whole new feature, every contribution makes OpenSound better.

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, tests and the release process.

1. Fork the repo and create a branch: `git checkout -b feat/my-idea`
2. Make your change and run `npm run typecheck && npm test`
3. If you touched the UI or playback, run `npm run test:e2e` too
4. Open a pull request describing **what** you changed and **why**. A screenshot or GIF is a big plus for UI changes.

### 💡 Ideas looking for a contributor

Not sure where to start? Any of these would make a great first PR:

- 🌍 **More languages**: the UI is available in English and French. Add a new language in `src/i18n/`.
- 🔑 **"Sign in to YouTube"**: share a YouTube session with the player, so Premium subscribers get ad-free playback and personalized recommendations.
- 🎨 **App icon and themes**: a proper `.ico`/`.icns` icon, a light theme, accent color picker.
- 🐧 **macOS and Linux builds**: test the app there and add electron-builder targets.
- 📻 **Last.fm / ListenBrainz scrobbling**.
- 🪟 **Mini player** window that stays on top.
- ⌨️ **Customizable keyboard shortcuts**.
- 🔍 **Search history** and recent searches.
- 🐛 Found a bug? [Open an issue](https://github.com/youtsuhodev/OpenSound/issues) with steps to reproduce it. Even better, send the fix!

### Code style

- TypeScript strict mode, no `any` unless there is a good reason.
- Keep parsers in `electron/ytm-parse.ts` pure and covered by fixture-based tests. YouTube changes its responses often, and tests are what keep us honest.
- Keep queue logic in `src/lib/queue.ts` pure and unit-tested.

## ⚖️ Disclaimer

OpenSound is a personal, non-commercial project. It is **not affiliated with, endorsed by, or sponsored by YouTube or Google**. Music, artwork and metadata belong to their respective owners and remain subject to [YouTube's Terms of Service](https://www.youtube.com/t/terms). Please don't sell or repackage this app as a commercial product.

## 📄 License

The source code is released under the [MIT License](LICENSE).
