# Marketplace submission

This file records the original upstream listing. The standalone project at https://github.com/kogekiplay/paseo-link-pilot uses `main` for direct Git installs. Its updates through 0.1.9 are documented below. The approved listing still points to the original upstream artifact.

Submitted through the official form on 2026-10-27: [submission #1264](https://github.com/getpaseo/plugins/issues/1264), [registry review #1265](https://github.com/getpaseo/plugins/pull/1265). The original artifact was approved and merged. The English-only listing correction needs a new reviewed commit before it reaches the registry.

## Form fields

**Title:** Link Pilot

**Source:** https://github.com/xzthemeofsss/paseo-plugins/tree/ef46ba62a203c89c0d160551a98008d32fed9d07/plugins/link-pilot

**Git reference:** `ef46ba62a203c89c0d160551a98008d32fed9d07`

**Category:** Utils

The submission selects this exact commit. The source PR targets `main`; the submitted artifact remains usable before merge.

## Listing material

- Name: Link Pilot
- Description: `paseo-plugin.json`
- Overview: `OVERVIEW.md`
- Keep the title, description and overview in English for every listing locale. Do not add manifest listing translations or translated overview files. Runtime settings, commands and errors remain localized.
- Icon: `assets/icon.png`
- Actual interface images: `assets/settings.en.png`, `assets/settings.zh-CN.png`, `assets/settings.dark.en.png`

Submitted image URLs:

- https://raw.githubusercontent.com/xzthemeofsss/paseo-plugins/ef46ba62a203c89c0d160551a98008d32fed9d07/plugins/link-pilot/assets/settings.en.png
- https://raw.githubusercontent.com/xzthemeofsss/paseo-plugins/ef46ba62a203c89c0d160551a98008d32fed9d07/plugins/link-pilot/assets/settings.zh-CN.png
- https://raw.githubusercontent.com/xzthemeofsss/paseo-plugins/ef46ba62a203c89c0d160551a98008d32fed9d07/plugins/link-pilot/assets/settings.dark.en.png

## Reviewer notes

- Runtime plugin ID: `link-pilot`; package version: `0.1.0`.
- Requires app and daemon 0.13.x. The click interceptor runs only in the desktop app. The native settings contribution also works on browser web.
- One active host installation per app. Its settings apply to chat links across connected hosts.
- No preparation command, runtime npm dependencies, lifecycle scripts, or downloads of software. Local-file menu actions use the daemon host's platform integration to copy the file, copy its absolute path, or reveal it in the file manager.
- Host settings use `defineSettings` / `registerSettings` / `useSettings`. Clicks read the public settings RPC before choosing a destination.
- External links use the public `openExternalUrl` API. Source-pane browser placement uses checked private app exports. The client fetches only its own same-origin app bundle to locate those exports; it does not evaluate the fetched text.
- The plugin reads clicked URLs/labels and workspace/pane context. It sends no agent messages and adds no telemetry or external service. Chosen URLs are visited by the selected browser.
- A dismissible error is shown if an intercepted action fails. An unavailable adapter keeps native link handling active.

## Validation, 2026-10-27

- Typecheck and lint pass.
- Two translation tests pass. All 9 Paseo locales have complete resource keys. A mounted React fixture and the SDK’s actual translation runtime verify live language changes for settings text, registered titles, command labels and transient errors without remounting.
- 46 link integration tests pass against the installed macOS Paseo 0.13.0 Markdown renderer and pure routing/file-classification modules. Controlled browser stores verify the source pane and both destinations for click and Command/Ctrl-click.
- Settings were saved in the real client, survived a page reload, and remain saved after simplifying the page to its two destination selectors. English, Chinese and dark-theme settings were checked in the official web client against the local 0.13.0 daemon. Images are raw screenshots of that settings page.
- Local installation loads as `running`; the earlier `in-app-links` prototype is disabled.
- Package dry run includes runtime entries, local imports, overviews and declared images, with no installed development dependencies.
- Windows/Linux desktop operation, compact/mobile settings layout, and a physical Command-click after this configuration change have not been separately verified. Gesture behavior is covered by the integration fixtures; the earlier local in-app opening fix was confirmed by the user before this release preparation.

Listing updates require a new pinned commit and registry review. Uploading the source PR does not update the published listing.

## Compatibility update

The `codex/link-pilot` source branch now carries package version `0.1.1`, uses the Paseo 0.15.4 SDK, and declares `>=0.15.4 <0.16.0`. On 2026-11-14 it passed typecheck, lint, 49 integration tests, the installed 0.15.4 bundle probe, package dry run, and a local daemon install and reload. The marketplace record remains pinned to the original 0.13.x artifact until a new review is submitted.

The standalone `main` branch's version `0.1.3` uses the Paseo 0.16.0 SDK and declares `>=0.15.4 <0.17.0`. This extends support to Paseo 0.16.x while keeping the existing link behavior. The original marketplace pin is unchanged.

### Standalone version 0.1.4

Requires the Paseo desktop app and daemon **0.15.4 through 0.17.x** (`>=0.15.4 <0.18.0`) and uses the Paseo 0.17.1 SDK.

- The settings page shows the host and save status, with **Swap** and **Reset defaults** shortcuts. Each web gesture has a two-option destination control, and the **Local files** section explains the built-in gestures.
- The local file menu and dismissible error banner adapt to light and dark appearance. The menu supports keyboard navigation, Escape to close, and positioning within the viewport.
- Web link routing, local file preview, file manager reveal, and the three file menu actions retain their behavior.

### Standalone version 0.1.5

File actions now support workspace-relative paths and file links Paseo recognizes in inline code, including `client/web.ts`, `client/web.ts:120`, bare filenames resolved by workspace suffix, and `~/` paths. An ordinary click keeps Paseo's native file preview. Right-click opens **Copy file**, **Copy file address**, and **Open in Finder**, in that order. Command-click on macOS or Ctrl-click on Windows and Linux reveals the file in the file manager.

Integration tests verified the new path handling against the installed macOS Paseo 0.17.4 desktop bundle. This release used the Paseo 0.17.1 SDK and declared `>=0.15.4 <0.18.0`.

### Standalone version 0.1.6

Requires the Paseo desktop app and daemon **0.15.4 through 0.18.x** (`>=0.15.4 <0.19.0`) and uses the Paseo 0.18.1 SDK. The test suite and bundle probe passed against the installed macOS Paseo 0.18.1 desktop bundle.

### Standalone version 0.1.7

Requires the Paseo desktop app and daemon **0.15.4 through 0.19.x** (`>=0.15.4 <0.20.0`) and uses the Paseo 0.19.0 SDK. All 78 tests and the bundle probe passed against the installed macOS Paseo 0.19.0 desktop bundle.

### Standalone version 0.1.8

Requires the Paseo desktop app and daemon **0.15.4 through 0.20.x** (`>=0.15.4 <0.21.0`) and uses the Paseo 0.20.2 SDK. The desktop bundle test loader now handles changes in dependency order. All 78 tests and the bundle probe passed against the installed macOS Paseo 0.20.2 desktop bundle.

### Standalone version 0.1.9

Requires the Paseo desktop app and daemon **0.15.4 through 0.21.x** (`>=0.15.4 <0.22.0`) and uses the Paseo 0.21.1 SDK. All 78 tests and the bundle probe passed against the installed macOS Paseo 0.21.1 desktop bundle.
