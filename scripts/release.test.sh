#!/usr/bin/env bash
# Tests test-record.js, release-check.js and publish-release.sh against a
# throwaway repo with a fake gh and build: nothing is published. Needs one
# app with its packages installed (npm ci). Run: scripts/release.test.sh
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
modules="$(ls -d "$here"/../*/node_modules/yaml 2>/dev/null | head -1)"
[[ -n "$modules" ]] || { echo "run npm ci in one of the apps with a test runner first" >&2; exit 1; }
modules="$(cd "$modules/.." && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
export T GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
failed=0
check() { if eval "$2"; then echo "ok   - $1"; else echo "FAIL - $1"; failed=1; tail -20 "$T/out"; fi; }
has() { grep -qF -- "$1" "$T/out"; }

mkdir "$T/bin"
printf '#!/usr/bin/env bash\n[[ "$1" == test && -f "$T/red" ]] && exit 1\nexit 0\n' > "$T/bin/npm"
printf '#!/usr/bin/env bash\necho "gh $*" >> "$T/gh.log"\n[[ "$1" == repo ]] && echo me/repo\nexit 0\n' > "$T/bin/gh"
printf '#!/usr/bin/env bash\nexit 0\n' > "$T/bin/curl"
chmod +x "$T/bin/"*; export PATH="$T/bin:$PATH"; touch "$T/gh.log"

git init -q --bare -b main "$T/origin.git"
git clone -q "$T/origin.git" "$T/repo" 2>/dev/null; cd "$T/repo"; git checkout -q -b main 2>/dev/null
mkdir -p scripts demo/src; cp "$here"/{test-record.js,release-check.js,publish-release.sh} scripts/
ln -s "$modules" demo/node_modules
printf 'node_modules\nbuild/\n' > demo/.gitignore
echo '{"name":"demo"}' > demo/package.json
echo '{"name":"Demo","versionName":"1.0.0","pluginKey":"Demo"}' > demo/PluginConfig.json
printf '// a note\nexport const a = (x: number): number => x + 1;\n' > demo/src/a.ts
printf '# Changes\n\n## v1.1.0\n\n- New thing.\n\n## v1.0.0\n\n- Old thing.\n' > demo/CHANGES.md
echo 'releases/download/demo-v1.1.0/demo.snplg' > demo/README.md
printf '#!/usr/bin/env bash\nmkdir -p build/outputs; [[ -f "$T/nobuild" ]] || echo x > build/outputs/demo.snplg; exit 2\n' > demo/buildPlugin.sh
chmod +x demo/buildPlugin.sh
cat > demo/TEST_CASES.md <<'MD'
# Test Cases

```yaml
id: TC-001
title: One
needs: []
steps:
  - do: Tap it.
    expect: It opens.
```

```yaml
id: TC-002
title: Two
needs: []
steps:
  - Draw.
  - do: Tap it.
    expect: [It opens., It closes.]
```

```yaml
id: TC-003
title: Covered otherwise
verification: {argument: x}
```
MD
commit() { git add -A; git commit -qm "$1"; git push -q origin main; }
commit init

# Records a run of a case the way the runner does: id, build, statuses.
record() { node - "$@" <<'JS'
const fs = require('fs'), [id, build, ...statuses] = process.argv.slice(2);
const r = require(`${process.env.T}/repo/scripts/test-record.js`);
const YAML = require(`${process.env.T}/repo/demo/node_modules/yaml`), f = 'demo/TEST_CASES.md';
fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/```yaml\n([\s\S]*?)\n```/g, (b, y) => {
  const d = YAML.parse(y);
  if (d.id !== id) return b;
  d.last_result = { date: '2026-01-01', checks: statuses.map(status => ({ status, note: null })), ...(build ? r.buildRecord('demo', build, d.steps) : {}) };
  return '```yaml\n' + YAML.stringify(d).trimEnd() + '\n```';
}));
JS
}
code() { node -p "require('$T/repo/scripts/test-record.js').codeFingerprint('demo','HEAD')"; }
rc() { node scripts/release-check.js "$@" > "$T/out" 2>&1 < /dev/null; }
publish() { scripts/publish-release.sh demo > "$T/out" 2>&1; }
build() { echo "1.0.0+main.$(git rev-parse --short HEAD)"; }

rc demo; check "never run: listed, not ready" '[[ $? != 0 ]] && has "TC-001" && has "not run" && ! has "TC-003"'
record TC-001 "" pass; record TC-002 "$(build)" pass pass
rc demo; check "pass without a build: listed; pass on this code: not" 'has "no build recorded" && ! has "TC-002"'
record TC-001 "$(build)" pass; commit results
rc demo; check "all passed on this code: ready" '[[ $? == 0 ]] && has "2 of 2" && has "READY: nothing"'

before="$(code)"
printf '/* other note */\nexport const a =\n  (x: number): number => x + 1; // same\n' > demo/src/a.ts
sed -i.bak 's/1\.0\.0/1.1.0/' demo/PluginConfig.json; rm demo/PluginConfig.json.bak
commit "release words"
check "comments, layout, version and docs don't change the code" '[[ "$(code)" == "$before" ]]'
rc demo; check "so the passes still count" '[[ $? == 0 ]]'
sed -i.bak 's/It closes\./It shuts./' demo/TEST_CASES.md; rm demo/TEST_CASES.md.bak
rc demo; check "changed step: listed" '[[ $? != 0 ]] && has "steps changed since" && ! has "TC-001"'
git checkout -q demo/TEST_CASES.md
record TC-001 "$(build).dirty" pass; rc demo; check "build with uncommitted changes: listed" 'has "no known commit"'
record TC-001 1.0.0 pass; rc demo; check "unstamped build: listed" 'has "no known commit"'
record TC-001 "$(build)" fail; rc demo; check "fail: listed" 'has "failed"'
record TC-002 "$(build)" pass skip; rc demo; check "skipped check: listed" 'has "not all checks answered"'
record TC-002 "$(build)" pass; rc demo; check "quit partway: listed" 'has "not all checks answered"'
git checkout -q demo/TEST_CASES.md

publish; check "publishes the commit, with this version's changes" '[[ $? == 0 ]] && grep -q "release create demo-v1.1.0 build/outputs/demo.snplg --target $(git rev-parse HEAD) --title Demo v1.1.0" "$T/gh.log"'
: > "$T/gh.log"; refused() { ! grep -q create "$T/gh.log"; }
touch "$T/red"; publish; check "red automated tests: refuses" '[[ $? != 0 ]] && refused'; rm "$T/red"
touch "$T/nobuild"; publish; check "failed build, old package still there: refuses" '[[ $? != 0 ]] && refused && has "build failed"'; rm "$T/nobuild"
echo x > demo/stray; publish; check "uncommitted changes: refuses" '[[ $? != 0 ]] && refused'; rm demo/stray
echo '- typo' >> demo/CHANGES.md; git commit -qam local; publish; check "commit not on GitHub: refuses" '[[ $? != 0 ]] && refused && has "differs from GitHub"'
git push -q origin main; git checkout -q -b other; publish; check "other branch: refuses" '[[ $? != 0 ]] && refused'; git checkout -q main
git tag demo-v1.1.0; git push -q origin demo-v1.1.0; publish; check "already released: refuses" 'refused && has "already exists"'; git push -q origin :demo-v1.1.0

sed -i.bak 's/x + 1/x + 2/' demo/src/a.ts; rm demo/src/a.ts.bak; commit "real change"
check "a code change changes the code" '[[ "$(code)" != "$before" ]]'
publish; check "code differs from the tested build: refuses, lists every case" '[[ $? != 0 ]] && refused && has "TC-001" && has "TC-002" && has "run on other code"'
rc --accept demo; check "accepting outside a terminal: refuses" '[[ $? == 2 ]] && has "in their own terminal"'
accept_case() { node -e "
const r = require('./scripts/test-record.js'), c = r.loadCases('demo').find(c => c.id === '$1');
r.accept('demo', '$1', {date: '2026-01-02', code: '$(code)', steps: r.stepsFingerprint(c.steps), why: 'only a constant'})"; }
accept_case TC-001; rc demo; check "one accepted: the other still blocks" '[[ $? != 0 ]] && has "only a constant" && has "or accept (1)"'
accept_case TC-002; rc demo; check "all accepted: ready, and still shown" '[[ $? == 0 ]] && has "0 of 2" && has "Accepted without that (2)"'
commit accepted; publish; check "accepted: publishes" '[[ $? == 0 ]] && ! refused'
sed -i.bak 's/x + 2/x + 3/' demo/src/a.ts; rm demo/src/a.ts.bak; commit "another change"
rc demo; check "acceptance ends with the next code change" '[[ $? != 0 ]] && has "or accept (2)"'

node -e "
const {loadedBuild} = require('./scripts/test-record.js'), l = v => 'I/ReactNativeJS( 1): \'[Demo] init build=' + v + '\'\r\n';
if (loadedBuild(l('1+a.1') + l('1+b.2') + 'x', 'Demo') !== '1+b.2' || loadedBuild(l('1'), 'Other') !== null) process.exit(1)"
check "installed build: the last one the plugin reported" '[[ $? == 0 ]]'
exit $failed
