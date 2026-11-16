# Hamlet's changes, on a release

Hamlet draws this server in its Files panel. Until the fork is built
from source, `apply.sh` makes Hamlet's server from an upstream release:

```sh
hamlet/apply.sh openvscode-server-v1.109.5-linux-x64 openvscode-hamlet
```

It copies the release and adds:

- the built-in extensions `theme-hamlet` (colours) and `hamlet-icons`
  (a file's icon beside its name, none on folders);
- `product.json`'s default settings;
- `workbench/hamlet.css` and `hamlet.js`, linked from the workbench page:
  the explorer drawn as Hamlet's tab strip, the fonts, and "Add to chat",
  which hands a selection or a viewer's area to Hamlet's window through
  `window.cef.emit({hamletContext})`;
- the source changes, made in the release's compiled code:
  `webClientServer.ts` (default settings reach the browser) and
  `explorerViewer.ts` (30px explorer rows).

Each patch checks it matched exactly once, so a new release that moved
the code fails here rather than serving a half-changed workbench.
