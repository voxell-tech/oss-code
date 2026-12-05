#!/usr/bin/env bash
# Adds Hamlet's workbench files to a built OpenVSCode Server: hamlet.css,
# hamlet.js and the fonts, linked from the workbench page. These live
# beside the source rather than in it, so both a server built from this
# fork and one made from an upstream release (apply.sh) get them here.
#
#   hamlet/extras.sh <server dir>
#
# The server dir holds out/vs/code/browser/workbench/workbench.html. Set
# PYTHON to the Python to run where python3 is not it (Windows).
set -euo pipefail

server=$(cd "$1" && pwd)
fork=$(cd "$(dirname "$0")/.." && pwd)

workbench=$server/out/vs/code/browser/workbench
if grep -q 'hamlet\.css' "$workbench/workbench.html"; then
	echo "$workbench/workbench.html already links hamlet.css" >&2
	exit 1
fi
cp "$fork/hamlet/workbench/hamlet.css" "$fork/hamlet/workbench/hamlet.js" "$workbench/"
cp -r "$fork/hamlet/workbench/fonts" "$workbench/"

"${PYTHON:-python3}" - "$workbench" <<'EOF'
import hashlib, sys
workbench = sys.argv[1]

def patch(path, old, new):
    with open(path, encoding="utf-8", newline="") as f:
        text = f.read()
    found = text.count(old)
    if found != 1:
        sys.exit(f"{path}: expected 1 of {old!r}, found {found}")
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text.replace(old, new))

# src/vs/code/browser/workbench/workbench.html: Hamlet's look and bridge,
# named by their contents so a browser that kept older ones fetches them.
def stamp(name):
    with open(f"{workbench}/{name}", "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()[:12]
css, js = stamp("hamlet.css"), stamp("hamlet.js")
patch(f"{workbench}/workbench.html",
      '<link rel="stylesheet" href="{{WORKBENCH_WEB_BASE_URL}}/out/vs/code/browser/workbench/workbench.css">',
      '<link rel="stylesheet" href="{{WORKBENCH_WEB_BASE_URL}}/out/vs/code/browser/workbench/workbench.css">\n'
      f'\t\t<link rel="stylesheet" href="{{{{WORKBENCH_WEB_BASE_URL}}}}/out/vs/code/browser/workbench/hamlet.css?v={css}">\n'
      f'\t\t<script src="{{{{WORKBENCH_WEB_BASE_URL}}}}/out/vs/code/browser/workbench/hamlet.js?v={js}"></script>')

# The workbench starts once Hamlet's fonts are in, so the editor measures
# its characters in them and its selections line up with its text.
patch(f"{workbench}/workbench.html",
      '<script type="module" src="{{WORKBENCH_WEB_BASE_URL}}/out/vs/code/browser/workbench/workbench.js"></script>',
      '<script>\n'
      '\t\tPromise.all([\'13.5px "JetBrains Mono"\', \'bold 13.5px "JetBrains Mono"\', \'italic 13.5px "JetBrains Mono"\', \'13px Inter\', \'15px Fraunces\']\n'
      '\t\t\t.map(font => document.fonts.load(font).catch(() => undefined)))\n'
      '\t\t\t.finally(() => {\n'
      '\t\t\t\tconst main = document.createElement(\'script\');\n'
      '\t\t\t\tmain.type = \'module\';\n'
      '\t\t\t\tmain.src = \'{{WORKBENCH_WEB_BASE_URL}}/out/vs/code/browser/workbench/workbench.js\';\n'
      '\t\t\t\tdocument.body.appendChild(main);\n'
      '\t\t\t});\n'
      '\t</script>')
EOF
echo "added Hamlet's workbench files to $server"
