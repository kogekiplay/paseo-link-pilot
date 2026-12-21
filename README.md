# Link Pilot

Choose where a click takes you from an assistant's web link: a browser tab in the same Paseo pane, or your system browser.

| Gesture                                             | Default        | Available destinations    |
| --------------------------------------------------- | -------------- | ------------------------- |
| Click                                               | In Paseo       | In Paseo / System browser |
| Command-click on macOS; Ctrl-click on Windows/Linux | System browser | In Paseo / System browser |

Open **Settings → Plugins → Link Pilot → Link behavior**, or search for **Link Pilot settings** in Command Center. Changes save automatically to the host installation. Each eligible click reads current settings, including changes made in another window. Settings, command labels and error messages follow Paseo’s language, with Arabic, English, Spanish, French, Japanese, Korean, Brazilian Portuguese, Russian and Simplified Chinese translations.

## URL rules

Add ordered URL rules in **Settings → Plugins → Link Pilot → Link behavior** to override where matching web links open (for example, keeping most links in Paseo while opening `slack.com` in your system browser).

- Rules are evaluated top to bottom before the default Click / Command-click behavior; the first match wins.
- Bare domains such as `slack.com` match both the apex domain and subdomains (`app.slack.com`, `team.slack.com`).
- Wildcards (`*.slack.com`, `github.com/org/*`), ports (`localhost:3000`), and explicit HTTP(S) schemes (`https://docs.google.com/spreadsheets`) are supported.

Enable Link Pilot on one host per app. That installation’s preferences apply to assistant chat links across connected hosts.

![Earlier Link Pilot settings layout in Paseo](assets/settings.en.png)

## What's new in 0.1.9

Link Pilot adds support for Paseo 0.21.x and uses the Paseo 0.21.1 SDK.

## What's new in 0.1.8

This release added support for Paseo 0.20.x using the Paseo 0.20.2 SDK. The desktop bundle test loader identifies JSX and file resolver dependencies independently of their order.

## What's new in 0.1.7

This release added support for Paseo 0.19.x using the Paseo 0.19.0 SDK.

## What's new in 0.1.6

This release added support for Paseo 0.18.x using the Paseo 0.18.1 SDK.

## What's new in 0.1.5

File actions now work on paths relative to the workspace, including inline code that Paseo recognizes as a file link. Examples include `client/web.ts`, `client/web.ts:120`, `~/notes.md`, and bare filenames such as `settings.tsx` that can match a file in a workspace subdirectory. These links retain Paseo's native preview on ordinary click and support the file menu and the platform's reveal shortcut.

## What's new in 0.1.4

This release added support for Paseo 0.17.x using the Paseo 0.17.1 SDK. The redesigned settings page shows the current host and save status at the top, with **Swap** and **Reset defaults** shortcuts. Each web link gesture has a two-option control for its destination, and a **Local files** section summarizes the built-in gestures.

The local file menu and the dismissible error banner adapt to light and dark appearance. Use the arrow keys to move through the file menu, Enter or Space to choose an action, and Escape to close it. The menu adjusts its position near the window edges. Web links and local files keep their existing click behavior and file actions.

## Install

Requires the Paseo **desktop app and daemon 0.15.4 through 0.21.x** (`>=0.15.4 <0.22.0`). The app checks the internal browser adapter at runtime. If the adapter is unavailable, Paseo handles links as usual.

```sh
paseo plugin add git:kogekiplay/paseo-link-pilot
```

If upgrading from the earlier local prototype, disable it first:

```sh
paseo plugin disable in-app-links
```

The runtime ID is `link-pilot`. The marketplace record remains pinned to the older 0.13.x artifact until a new review is submitted.

The standalone repository's default branch is `main`. Git installations update from this branch with `paseo plugin update link-pilot --yes`. Local source edits require a commit, push, and plugin update to reach a Git installation; `reload` alone uses the already installed files.

## Scope and data

Link Pilot handles HTTP(S) and file links in visible assistant chat messages, including `file://` URLs and absolute paths. In-app web destinations open in the source chat's pane, even when another pane has focus. For file links, right-click opens **Copy file**, **Copy file address**, and **Open in Finder**, in that order. Command-click on macOS or Ctrl-click on Windows and Linux reveals the file in the file manager. Downloads, user messages, Shift/Alt-click and middle-click keep Paseo's normal behavior. Browser web and mobile retain native link handling and can still edit the host preferences in settings.

The plugin reads the clicked URL and label, active workspace and pane context, saved preferences, and Paseo's own same-origin JavaScript bundle. It uses private app interfaces for source-pane placement and validates them before attaching the listener. A future Paseo update can require an adapter update.

The plugin has no external backend or telemetry service. Preferences are stored by the Paseo daemon. Web links open through Paseo's browser or the system browser. The local-file menu copies either a Finder file object or its absolute path, and opens the daemon host's file manager when requested. The plugin does not send chat messages, call an AI provider, or install software at runtime. If settings cannot be read or an action fails after interception, a dismissible error appears instead of trying another destination.

## Development and validation

```sh
npm ci --ignore-scripts
npm run typecheck
npm run lint
npm test
npm run probe
npm run format
npm pack --dry-run --ignore-scripts
```

The focused integration suite reads the installed macOS Paseo app's real Markdown link renderer and pure routing/file-classification modules. Set `PASEO_BUNDLE` to a packaged desktop entry JavaScript file on another machine. Browser stores and navigation are controlled test fixtures. Tests do not contact a daemon or open real external websites.

For 0.1.9, all 78 tests and the bundle probe passed against the installed macOS Paseo 0.21.1 desktop bundle. The suite covers source-pane placement, both web destinations, settings changes and the local file menu. Browser navigation, Finder and clipboard callbacks use controlled fixtures. Windows and Linux desktop behavior and native mobile behavior have not been independently exercised.

See [the listing overview](OVERVIEW.md) and [marketplace submission](MARKETPLACE.md). The listing title, description and overview use English in every locale; settings, commands and errors follow Paseo’s language.

## Attribution

This maintained version is derived from [xzthemeofsss/paseo-plugins](https://github.com/xzthemeofsss/paseo-plugins), originally under `plugins/link-pilot` on `codex/link-pilot`. The original MIT license and author credit are preserved. The standalone history retains the commits that changed this plugin.
