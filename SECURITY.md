# Security Policy

## Supported versions

Only the latest release gets security fixes. Since 2.0.3, OpenSound updates itself (or tells you when a new version is out), so staying on the latest version is the best protection.

| Version | Supported |
| ------- | --------- |
| Latest 2.x release | ✅ |
| Older 2.x releases | ❌ (please update) |
| 1.x | ❌ |

## Reporting a vulnerability

**Please do not open a public issue for security problems.**

Report it privately through GitHub instead:

1. Go to the [Security tab](https://github.com/youtsuhodev/OpenSound/security) of the repository.
2. Click **Report a vulnerability** (or open [this form](https://github.com/youtsuhodev/OpenSound/security/advisories/new) directly).

Please include:

- the OpenSound version and your operating system;
- what an attacker could do, and what they need to do it;
- steps to reproduce, or a proof of concept;
- a suggested fix, if you have one.

### What happens next

OpenSound is maintained by one person in their free time, so these are goals, not guarantees:

- **Within 7 days**: you get a reply confirming the report was received.
- **Within 30 days**: a fix is released for confirmed issues, or you get an update on progress if it takes longer.
- The fix ships in a new release, and a GitHub security advisory describes the problem once users have had time to update.
- You are credited in the advisory, unless you prefer to stay anonymous.

If the report is declined (for example because it is out of scope), you get an explanation.

## Scope

In scope, issues in OpenSound itself, for example:

- code running in the app's window gaining access to the main process, files or the system (Electron IPC, preload bridge, opened links);
- the updater installing something that is not an official OpenSound release;
- a crafted backup file (Settings → Import) doing more than replacing the library;
- the app sending your data anywhere it shouldn't.

Out of scope:

- problems in YouTube, YouTube Music, Discord, LRCLIB or GitHub themselves;
- attacks that need someone to already control your computer or your user account;
- the Windows SmartScreen and macOS warnings: the installers are not code-signed, and this is known;
- vulnerable dependencies with no demonstrated impact on OpenSound (Dependabot already tracks these).

## Staying safe

- Download OpenSound only from the [GitHub releases page](https://github.com/youtsuhodev/OpenSound/releases). Any other source may be modified.
- OpenSound needs no account and has no telemetry. Signing in to YouTube is optional: it happens on Google's own page, and the session cookies stay in the app's data folder. Your library stays in a local `library.json` file.
- The app only connects to YouTube Music and the YouTube player (music), LRCLIB (lyrics), GitHub (update checks and the contributor list) and, if you turn it on, the Discord app running on your computer.
