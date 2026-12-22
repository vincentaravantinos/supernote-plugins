#!/usr/bin/env bash
# Publish an app's release, or refuse (PCR-017): only from an up-to-date
# main, only if release-check.js finds nothing left to re-run or accept and
# npm test passes, with a package built here from that same commit.
# Before it: version, changelog heading and README link are on main
# (release.md step 7). Usage: scripts/publish-release.sh <app-folder>
set -euo pipefail

die() { printf '\nNOT PUBLISHED: %s\n' "$*" >&2; exit 1; }
[[ $# -eq 1 ]] || { echo "usage: scripts/publish-release.sh <app-folder>" >&2; exit 2; }
app="${1%/}"
root="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
cd "$root"
[[ -f "$app/PluginConfig.json" ]] || die "no app $app."
clean() { [[ -z "$(git status --porcelain)" ]]; }

[[ "$(git rev-parse --abbrev-ref HEAD)" == "main" ]] || die "this folder is not on main."
clean || die "there are uncommitted changes."
git fetch -q origin main
[[ "$(git rev-parse HEAD)" == "$(git rev-parse origin/main)" ]] || die "main differs from GitHub's main."
sha="$(git rev-parse HEAD)"

cd "$app"
field() { node -p "JSON.parse(require('fs').readFileSync('$1','utf8').replace(/^\uFEFF/,'')).$2"; }
name="$(field package.json name)"; plugin="$(field PluginConfig.json name)"; version="$(field PluginConfig.json versionName)"
tag="$app-v$version"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "version $version is not X.Y.Z."
heading="$(grep -m1 '^## ' CHANGES.md)"
[[ "$heading" == "## v$version" || "$heading" == "## v$version "* ]] || die "the first heading in CHANGES.md is not \"## v$version\"."
grep -qF "releases/download/$tag/$name.snplg" README.md || die "README.md's download link is not the one of $tag."
[[ -z "$(git ls-remote --tags origin "refs/tags/$tag")" ]] || die "$tag already exists."

npm ci --no-audit --no-fund
node "$root/scripts/release-check.js" "$app" || die "see the list above: re-run each case, or accept it by name."
npm test || die "the automated tests fail."

out="build/outputs/$name.snplg"
rm -f "$out"
./buildPlugin.sh || true # also fails when no tablet takes the copy
[[ -f "$out" ]] || die "the build failed."
{ clean && [[ "$(git rev-parse HEAD)" == "$sha" ]]; } || die "files changed during the build."

notes="$(mktemp)"; trap 'rm -f "$notes"' EXIT
awk '/^## /{n++; next} n==1' CHANGES.md > "$notes"
gh release create "$tag" "$out" --target "$sha" --title "$plugin v$version" --notes-file "$notes"
repo="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
curl -fsSL -o /dev/null "https://github.com/$repo/releases/download/$tag/$name.snplg" \
  || { echo "Published, but the README's download link doesn't work yet: check it." >&2; exit 1; }
echo "Published $plugin v$version from $sha."
