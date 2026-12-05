#!/usr/bin/env bash
# Builds Hamlet's OpenVSCode Server from an upstream release and this
# fork, for Linux, where the fork is not built from source: it copies the
# release, adds the fork's built-in extensions, workbench files
# (extras.sh) and default settings, and makes the fork's source changes
# in the release's compiled code.
#
#   hamlet/apply.sh <release dir> <out dir>
#
# The release is openvscode-server-v1.109.5-linux-x64, unpacked. The
# Windows and macOS servers are built from source instead
# (.github/workflows/hamlet-release.yml), which needs only extras.sh.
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

"$fork/hamlet/extras.sh" "$out"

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

# src/vs/workbench/contrib/files/browser/views/explorerViewer.ts: the
# explorer's rows are 30px tall.
patch(f"{out}/out/vs/code/browser/workbench/workbench.js",
      r"static\{this\.ITEM_HEIGHT=22\}(getHeight\(e\)\{return \w+\.ITEM_HEIGHT\}getTemplateId\(e\)\{return \w+\.ID\}\})",
      r"static{this.ITEM_HEIGHT=30}\1", regex=True)
EOF
echo "built $out"
