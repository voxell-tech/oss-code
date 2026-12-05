# Hamlet's changes

Hamlet draws this server in its Files panel. Its changes live in two
places:

- in the source: the built-in extension `extensions/theme-hamlet`
  (colours), `product.json`'s default settings, `webClientServer.ts`
  (default settings reach the browser) and `explorerViewer.ts` (30px
  explorer rows);
- beside it, in `hamlet/workbench`: `hamlet.css` and `hamlet.js`, and the
  fonts, which `extras.sh` adds to a built server and links from its
  workbench page, named by their contents. They draw the explorer as
  Hamlet's tab strip, set the fonts, and add "Add to chat", which hands a
  selection or a viewer's area to Hamlet's window through
  `window.cef.emit({hamletContext})`. The page starts the workbench once
  the fonts are in.

## Windows and macOS: from source

`.github/workflows/hamlet-release.yml` builds the server from source for
Windows x64 and macOS arm64, which upstream does not release. It compiles
the JavaScript once on Linux, then on each platform builds the native
modules, runs `vscode-reh-web-<platform>-<arch>-min-ci` (which fetches
Node.js), runs `extras.sh`, and starts the server to check its page.

Pushing a tag `hamlet-ide-v<version>` publishes a release (a pre-release
when the version has a dash, as `hamlet-ide-v1.109.5-1`) with:

- `openvscode-hamlet-win32-x64.zip`
- `openvscode-hamlet-darwin-arm64.tar.gz`
- `SHA256SUMS`

Each archive holds one folder, `openvscode-hamlet/`, with the server's
start script (`bin/openvscode-server.cmd` on Windows,
`bin/openvscode-server` on macOS), its Node.js (`node.exe` or `node`),
`out/`, `extensions/` and `product.json`. Run by hand
(`gh workflow run hamlet-release.yml --ref <branch>`, once the workflow
is on main), it only uploads the archives as the run's artifacts.

The JavaScript is compiled without mangling, which needs more memory
than GitHub's runners have. Windows builds on `windows-2022` and macOS
on `macos-15`: the newer images' compilers (Visual Studio 2026, Xcode
26) do not build the native modules.

The build's commit is this fork's, so a new build serves its workbench
from a new path and a browser that kept the old one fetches it again.

## Linux: from an upstream release

`apply.sh` makes Hamlet's server from upstream's Linux release:

```sh
hamlet/apply.sh openvscode-server-v1.109.5-linux-x64 openvscode-hamlet
```

It copies the release, adds `theme-hamlet` and `product.json`'s default
settings, runs `extras.sh`, and makes the two source changes in the
release's compiled code. Each patch checks it matched exactly once, so a
new release that moved the code fails here rather than serving a
half-changed workbench.
