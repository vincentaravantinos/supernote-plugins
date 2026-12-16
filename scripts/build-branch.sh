#!/usr/bin/env bash
# Build one app from this checkout, stamped with its branch and commit
# (PCR-006). The stamp goes into versionName (shown on the tablet) and the
# .snplg file name (in build/outputs/ and in MyStyle on the tablet).
# PluginConfig.json is restored afterwards: the stamp is never committed.
# Each build replaces the branch's older builds on the tablet (PCR-007).
# Usage: scripts/build-branch.sh <app-folder>
#        scripts/build-branch.sh --clean <app-folder> <branch>
#          deletes that branch's builds from the tablet once its testing
#          is done (run before removing its worktree).
set -euo pipefail

usage="usage: scripts/build-branch.sh [--clean] <app-folder> [<branch>]"
clean=""; [[ "${1:-}" == "--clean" ]] && { clean=1; shift; }
app="${1:?$usage}"
root="$(git -C "$(dirname "$0")/.." rev-parse --show-toplevel)"
cd "$root/$app"
name="$(python3 -c "import json;print(json.load(open('package.json'))['name'])")"

branch="${2:-$(git rev-parse --abbrev-ref HEAD)}"
# claude/project-thread-vx4xnp -> vx4xnp; main -> main
short="${branch##*/}"; short="${short#project-thread-}"

# Removes this branch's builds from the tablet: stamped builds are
# <name>-<short>.<sha>[.dirty].snplg.
remove_from_tablet() {
  command -v adb >/dev/null || { echo "adb not found: tablet not cleaned" >&2; return 1; }
  adb shell "rm -f /sdcard/MyStyle/$name-$short.*.snplg"
}

if [[ -n "$clean" ]]; then
  remove_from_tablet
  rm -f build/outputs/"$name-$short".*.snplg
  echo "Removed $name-$short.*.snplg from the tablet (MyStyle) and build/outputs"
  exit 0
fi

sha="$(git rev-parse --short HEAD)"
dirty=""; [[ -n "$(git status --porcelain -- .)" ]] && dirty=".dirty"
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

out="build/outputs/$name.snplg"
[[ -f "$out" ]] || { echo "No $out: build failed" >&2; exit 1; }
stamped="build/outputs/$name-$stamp.snplg"
cp "$out" "$stamped"

# buildPlugin.sh pushed $name.snplg; rename it on the tablet so each
# branch's build keeps its own name in the Add Plugin list, after
# removing the branch's older builds.
on_device=""
if [[ $status -eq 0 ]] && remove_from_tablet 2>/dev/null && \
   adb shell mv "/sdcard/MyStyle/$name.snplg" "/sdcard/MyStyle/$name-$stamp.snplg" 2>/dev/null; then
  on_device="/sdcard/MyStyle/$name-$stamp.snplg"
fi

echo
echo "Built:    $stamped"
echo "On tablet: ${on_device:-NOT pushed}"
echo "Install it, then check Settings → Apps → Plugins shows version $version"
