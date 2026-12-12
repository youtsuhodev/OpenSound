# Contributing to OpenSound

Thanks for helping out! Typo fixes, bug fixes and new features are all welcome.

## Setup

You need [Node.js](https://nodejs.org) 20 or newer. The project uses **npm** (`package-lock.json`).

```bash
git clone https://github.com/<your-username>/OpenSound.git
cd OpenSound
npm install
npm run dev
```

`npm run dev` rebuilds the Electron main process once, then starts Vite with hot reload for the UI. If you change files in `electron/` or `shared/`, restart it.

## Workflow

1. Open an issue first for big changes, so we can agree on the approach.
2. Create a branch: `git checkout -b feat/my-idea` or `fix/the-bug`.
3. Make your change.
4. Run the checks:
   ```bash
   npm run typecheck
   npm test
   npm run test:e2e   # if you touched the UI or playback
   ```
5. Open a pull request saying **what** you changed and **why**. Add a screenshot or GIF for UI changes.

CI runs the type check, the unit tests and the build on every pull request.

## Tests

| Command | What it covers |
|---|---|
| `npm test` | Unit tests: parsers, queue logic, lyrics, library |
| `npm run test:live` | Live tests against YouTube Music (needs network) |
| `npm run test:e2e` | End-to-end scenarios in the real app (Playwright) |
| `npm run test:playback` | Long-playback bench: seeking, transitions, repeat, radio |

YouTube changes its API responses often. When a parser breaks, refresh the fixtures in `tests/fixtures/` with `npm run build:electron && node scripts/capture-fixtures.cjs`, then fix the parser until `npm test` passes.

## Code style

- TypeScript strict mode. Avoid `any` unless there is a good reason.
- Keep `electron/ytm-parse.ts` pure and covered by fixture-based tests.
- Keep queue logic in `src/lib/queue.ts` pure and unit-tested.
- Types used by both the main process and the UI go in `shared/types.ts`.
- No hardcoded UI text: add every string to both `src/i18n/fr.ts` and `src/i18n/en.ts`, then read it with `useT()` in components or `getT()` elsewhere. TypeScript fails if `en.ts` is missing a key.
- The small PNG icons in `resources/` (notification area, Windows taskbar buttons) are generated: edit `scripts/render-icons.cjs`, then run `npx electron scripts/render-icons.cjs`.

## Adding a language

1. Copy `src/i18n/en.ts` to a new file (for example `de.ts`) and translate every value.
2. Register it in `src/i18n/index.ts` (the `Lang` type, `dictionaries` and `resolveLang`).
3. Add it to `UiLanguage` in `shared/types.ts` and to the language picker in `src/pages/Settings.tsx`.
4. Translate the few main-process strings in `MAIN_TEXT` in `electron/main.ts`.

## Releases

Maintainers push a tag like `V2.1.0` (or `v2.1.0`):

```bash
git tag V2.1.0
git push origin V2.1.0
```

The Release workflow uses the tag as the app version, builds the installers on GitHub's runners and publishes them in a GitHub Release:

- Windows: `.exe` installer (NSIS)
- macOS: `.dmg` for Intel (x64) and Apple Silicon (arm64)
- Linux: `.AppImage` and `.deb`

The apps are not code-signed, so Windows SmartScreen and macOS Gatekeeper will warn on first launch.

The release also contains `latest.yml` and `latest-linux.yml`. Installed apps read them to update themselves (see `electron/updater.ts`):

- Windows and AppImage: the update downloads in the background, and a "Restart to update" button appears.
- macOS (unsigned apps can't self-update) and `.deb`: the app compares its version with the latest GitHub Release and links to the download page.

Checks run at startup and every 6 hours, and can be turned off in Settings. They only run in the packaged app, not with `npm run dev`.

To build an installer for your own OS locally: `npm run build && npx electron-builder --publish never`.
