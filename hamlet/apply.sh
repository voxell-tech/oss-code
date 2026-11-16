#!/usr/bin/env bash
# Builds Hamlet's OpenVSCode Server from an upstream release and this
# fork, until the fork is built from source: it copies the release, adds
# the fork's built-in extensions, workbench files and default settings,
# and makes the fork's source changes in the release's compiled code.
#
#   hamlet/apply.sh <release dir> <out dir>
#
# The release is openvscode-server-v1.109.5-linux-x64, unpacked.
set -euo pipefail

release=$(realpath "$1")
out=$2
fork=$(realpath "$(dirname "$0")/..")

rm -rf "$out"
cp -r "$release" "$out"
out=$(realpath "$out")

for extension in theme-hamlet; do
	cp -r "$fork/extensions/$extension" "$out/extensions/"
done

workbench=$out/out/vs/code/browser/workbench
cp "$fork/hamlet/workbench/hamlet.css" "$fork/hamlet/workbench/hamlet.js" "$workbench/"
cp -r "$fork/hamlet/workbench/fonts" "$workbench/"

python3 - "$fork" "$out" <<'EOF'
import json, re, sys
fork, out = sys.argv[1], sys.argv[2]

def patch(path, old, new, count=1, regex=False):
    with open(path) as f:
        text = f.read()
    found = len(re.findall(old, text)) if regex else text.count(old)
    if found != count:
        sys.exit(f"{path}: expected {count} of {old!r}, found {found}")
    text = re.sub(old, new, text) if regex else text.replace(old, new)
    with open(path, "w") as f:
        f.write(text)

# product.json: the fork's default settings.
with open(f"{fork}/product.json") as f:
    defaults = json.load(f)["configurationDefaults"]
with open(f"{out}/product.json") as f:
    product = json.load(f)
product["configurationDefaults"] = defaults
with open(f"{out}/product.json", "w") as f:
    json.dump(product, f, indent="\t")

# src/vs/server/node/webClientServer.ts: the defaults reach the browser.
patch(f"{out}/out/server-main.js",
      "productConfiguration:x,callbackRoute:g}",
      "productConfiguration:x,configurationDefaults:this.i.configurationDefaults,callbackRoute:g}")

# src/vs/code/browser/workbench/workbench.html: Hamlet's look and bridge,
# named by their contents so a browser that kept older ones fetches them.
import hashlib
def stamp(name):
    with open(f"{out}/out/vs/code/browser/workbench/{name}", "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()[:12]
css, js = stamp("hamlet.css"), stamp("hamlet.js")
patch(f"{out}/out/vs/code/browser/workbench/workbench.html",
      '<link rel="stylesheet" href="{{WORKBENCH_WEB_BASE_URL}}/out/vs/code/browser/workbench/workbench.css">',
      '<link rel="stylesheet" href="{{WORKBENCH_WEB_BASE_URL}}/out/vs/code/browser/workbench/workbench.css">\n'
      f'\t\t<link rel="stylesheet" href="{{{{WORKBENCH_WEB_BASE_URL}}}}/out/vs/code/browser/workbench/hamlet.css?v={css}">\n'
      f'\t\t<script src="{{{{WORKBENCH_WEB_BASE_URL}}}}/out/vs/code/browser/workbench/hamlet.js?v={js}"></script>')

# The workbench starts once Hamlet's fonts are in, so the editor measures
# its characters in them and its selections line up with its text.
patch(f"{out}/out/vs/code/browser/workbench/workbench.html",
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

# src/vs/workbench/contrib/files/browser/views/explorerViewer.ts: the
# explorer's rows are 30px tall.
patch(f"{out}/out/vs/code/browser/workbench/workbench.js",
      r"static\{this\.ITEM_HEIGHT=22\}(getHeight\(e\)\{return \w+\.ITEM_HEIGHT\}getTemplateId\(e\)\{return \w+\.ID\}\})",
      r"static{this.ITEM_HEIGHT=30}\1", regex=True)
EOF
echo "built $out"
