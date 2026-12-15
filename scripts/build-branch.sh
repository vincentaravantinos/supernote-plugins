#!/usr/bin/env bash
# Build one app from this checkout, stamped with its branch and commit
# (PCR-006). The stamp goes into versionName (shown on the tablet) and the
# .snplg file name (in build/outputs/ and in MyStyle on the tablet).
# PluginConfig.json is restored afterwards: the stamp is never committed.
# Usage: scripts/build-branch.sh <app-folder>
set -euo pipefail

app="${1:?usage: scripts/build-branch.sh <app-folder>}"
root="$(git -C "$(dirname "$0")/.." rev-parse --show-toplevel)"
cd "$root/$app"

branch="$(git rev-parse --abbrev-ref HEAD)"
sha="$(git rev-parse --short HEAD)"
dirty=""; [[ -n "$(git status --porcelain -- .)" ]] && dirty=".dirty"
# claude/project-thread-vx4xnp -> vx4xnp; main -> main
short="${branch##*/}"; short="${short#project-thread-}"
stamp="${short}.${sha}${dirty}"

cfg="PluginConfig.json"
cp "$cfg" "$cfg.orig"
trap 'mv "$cfg.orig" "$cfg"' EXIT
python3 - "$cfg" "$stamp" <<'PY'
import json, sys
path, stamp = sys.argv[1], sys.argv[2]
with open(path, encoding='utf-8-sig') as f:
    cfg = json.load(f)
cfg['versionName'] = f"{cfg['versionName'].split('+')[0]}+{stamp}"
with open(path, 'w', encoding='utf-8') as f:
    json.dump(cfg, f, indent=2, ensure_ascii=False)
    f.write('\n')
PY
version="$(python3 -c "import json;print(json.load(open('$cfg'))['versionName'])")"

status=0
./buildPlugin.sh || status=$?

name="$(python3 -c "import json;print(json.load(open('package.json'))['name'])")"
out="build/outputs/$name.snplg"
[[ -f "$out" ]] || { echo "No $out: build failed" >&2; exit 1; }
stamped="build/outputs/$name-$stamp.snplg"
cp "$out" "$stamped"

# buildPlugin.sh pushed $name.snplg; rename it on the tablet so each
# branch's build keeps its own name in the Add Plugin list.
on_device=""
if [[ $status -eq 0 ]] && command -v adb >/dev/null && \
   adb shell mv "/sdcard/MyStyle/$name.snplg" "/sdcard/MyStyle/$name-$stamp.snplg" 2>/dev/null; then
  on_device="/sdcard/MyStyle/$name-$stamp.snplg"
fi

echo
echo "Built:    $stamped"
echo "On tablet: ${on_device:-NOT pushed}"
echo "Install it, then check Settings → Apps → Plugins shows version $version"
