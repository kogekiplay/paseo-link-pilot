# Link Pilot

Choose where assistant chat web links open. Set ordinary click and Command-click independently to **In Paseo** or **System browser**. On Windows and Linux, use Ctrl-click.

By default, a click opens a browser tab in the pane containing the chat, and Command-click opens your system browser. You can reverse these choices or use the same destination for both gestures.

Enable the plugin on one host per app. Its saved preferences apply to chat links across connected hosts.

## Set your preferences

Open **Settings → Plugins → Link Pilot → Link behavior**, or find **Link Pilot settings** in Command Center. The page shows the current host and save status, with shortcuts to swap destinations or restore defaults. Preferences save automatically for the current host and apply on the next click. The interface, command labels and error messages follow Paseo’s language.

Requires the Paseo desktop app and daemon **0.15.4 through 0.17.x** (`>=0.15.4 <0.18.0`). Link handling has been tested against the macOS Paseo 0.17.4 desktop bundle. If the old local `in-app-links` prototype is enabled, disable it first. Browser web and mobile keep their normal link behavior.

## Link handling and data

The plugin handles web and file links in visible assistant chat messages. In-app web links open in the pane containing the chat, including split workspaces. File links can be `file://` URLs, absolute paths, paths relative to the workspace, or paths starting with `~/`. This includes paths Paseo recognizes in inline code, such as `client/web.ts` and `client/web.ts:120`. A bare filename such as `settings.tsx` can match a file in a workspace subdirectory.

Ordinary clicks on these file links keep Paseo's native preview. Command-click on macOS or Ctrl-click on Windows and Linux reveals the file in the file manager. Right-click opens a menu with **Copy file**, **Copy file address**, and **Open in Finder**, in that order. The menu adapts to light and dark appearance and supports keyboard navigation and Escape. Downloads, user messages, Shift/Alt-click and middle-click keep their normal behavior.

It reads the clicked link and label, workspace and pane context, host preferences, and Paseo's own same-origin application bundle. Source-pane placement depends on private Paseo interfaces, which are checked at runtime and may require updates after a Paseo release. If the adapter is unavailable, normal link handling stays active.

Preferences are stored by the Paseo daemon. Web links contact their destination through the chosen browser. Local-file actions use daemon-side platform integration to copy a Finder file object, copy the absolute path, or reveal the file. The plugin adds no external backend or telemetry, sends no prompts or tool results to model providers, and installs no software while running. A settings or action failure after interception shows an error without trying another destination.
