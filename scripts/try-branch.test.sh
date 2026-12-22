#!/usr/bin/env bash
# Tests try-branch.sh against a throwaway repo, a fake adb and a fake test
# runner: no tablet, no network. Run: scripts/try-branch.test.sh
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
export T GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
failed=0
check() { if eval "$2"; then echo "ok   - $1"; else echo "FAIL - $1"; failed=1; tail -20 "$T/out"; fi; }
has() { grep -qF -- "$1" "$T/out"; }

mkdir -p "$T/bin" "$T/tablet"
cat > "$T/bin/adb" <<'ADB'
#!/usr/bin/env bash
# $T/offline: no tablet. $T/loads: the versions the plugin reports when it
# loads, one per line; "same" = the build just pushed.
echo "$*" >> "$T/adb.log"
case "$1" in
  get-state) [[ -f "$T/offline" ]] && exit 1; echo device ;;
  logcat) n=1; while read -r v; do
            sleep "${n:-0}"; n=3 # longer than the script's 2 s look
            [[ "$v" == same ]] && v="1.0.0+$(ls "$T/tablet" | sed 's/^demo-//;s/\.snplg$//')"
            echo "12-22 10:00:00.000 I/ReactNativeJS( 1): [Demo] init build=$v"
          done < "$T/loads"; exec sleep 60 ;;
  shell) cmd="${*:2}"; eval "${cmd//\/sdcard\/MyStyle/$T/tablet}" ;;
esac
ADB
printf '#!/usr/bin/env bash\necho "npm $*" >> "$T/npm.log"\n[[ "$1" == ci ]] && mkdir -p node_modules\n[[ "$1" == test && -f "$T/red" ]] && exit 1\nexit 0\n' > "$T/bin/npm"
chmod +x "$T/bin/"*; export PATH="$T/bin:$PATH"

git init -q --bare -b main "$T/origin.git"
main="$T/supernote-plugins"
git clone -q "$T/origin.git" "$main" 2>/dev/null; cd "$main"; git checkout -q -b main 2>/dev/null
mkdir -p scripts supernote-demo/scripts supernote-demo/src
cp "$here/build-branch.sh" "$here/try-branch.sh" scripts/
cd supernote-demo
echo '{"name":"demo"}' > package.json; echo '{}' > package-lock.json
echo '{"versionName":"1.0.0","pluginKey":"Demo"}' > PluginConfig.json
echo 'export const BUILD_TAG = versionName;' > src/constants.ts
printf 'node_modules/\nbuild/\ntest-logs/\n' > .gitignore
printf 'id: TC-001\nid: TC-002\n' > TEST_CASES.md
printf '#!/usr/bin/env bash\nmkdir -p build/outputs; echo x > build/outputs/demo.snplg; cp build/outputs/demo.snplg "$T/tablet/"\n' > buildPlugin.sh
# Same prompts and closing line as the real runner, one check per case.
cat > scripts/run-tests.js <<'JS'
const fs = require('fs'), id = process.argv[3];
console.log(`runner told ${process.env.TEST_BUILD}`);
process.stdout.write('Result? ');
const b = Buffer.alloc(1); let a = '';
while (fs.readSync(0, b, 0, 1) && b[0] !== 10) a += b;
if (a !== 'q') fs.appendFileSync('TEST_CASES.md', `# ${id} ${a}\n`);
fs.mkdirSync('test-logs', {recursive: true}); fs.writeFileSync(`test-logs/${id}.log`, a);
console.log(`\n${a === 'q' ? 0 : 1} case(s) fully recorded (1 case(s) written to TEST_CASES.md): ` +
  `${+(a === 'p')} check(s) passed, ${+(a === 'f')} failed, ${+(a === 's')} skipped.`);
JS
chmod +x buildPlugin.sh; cd ..
git add -A; git commit -qm init; git push -q origin main
b=claude/project-thread-abc; wt="$T/supernote-plugins-wt/abc"
git push -q origin "main:$b"
echo same > "$T/loads"
# Answers only once asked: what is typed while waiting for the install is
# read as the answer to that wait.
type_in() {
  [[ -n "$1" ]] || return 0
  local i
  for i in {1..100}; do grep -qE "== Test case|Type y|STOPPED" "$T/out" && break; sleep 0.2; done
  printf "$1"
}
try() { local input="$1"; shift; : > "$T/out"; type_in "$input" | timeout 60 "$main/scripts/try-branch.sh" "$@" > "$T/out" 2>&1; rc=$?; }
remote() { git -C "$T/origin.git" "$@"; }

try 'p\np\n' supernote-demo $b TC-001 TC-002
check "all pass: says so" '[[ $rc == 0 ]] && has "All passed and pushed"'
check "the runner is told the installed build" 'has "runner told 1.0.0+abc."'
check "results are on GitHub, with version and verdicts" 'remote log -1 --format=%B $b | grep -q "^demo: on-device results on 1.0.0+abc\." && remote log -1 --format=%B $b | grep -q "^TC-002: pass"'
check "only TEST_CASES.md is committed" '[[ "$(remote show --format= --name-only $b)" == supernote-demo/TEST_CASES.md ]]'
check "main folder untouched" '[[ -z "$(git -C "$main" status --porcelain)" && "$(git -C "$main" branch --show-current)" == main ]]'

git clone -q -b $b "$T/origin.git" "$T/cloud"; echo fix > "$T/cloud/fix"; git -C "$T/cloud" add -A; git -C "$T/cloud" commit -qm fix; git -C "$T/cloud" push -q
printf '1.0.0+other.1234567\nsame\n' > "$T/loads"
try 'f\n' supernote-demo $b TC-001
check "takes the branch's new commits" '[[ -f "$wt/fix" ]]'
check "wrong build installed: reported, then waits for the right one" 'has "still runs 1.0.0+other.1234567" && has "The tablet runs 1.0.0+abc."'
check "fail: pushed and says what to write" 'has "some test failed" && remote log -1 --format=%B $b | grep -q "TC-001: FAIL"'
check "packages installed once for one lock file" '[[ $(grep -c "npm ci" "$T/npm.log") == 1 ]]'

echo same > "$T/loads"
before=$(remote rev-parse $b); try 'q\n' supernote-demo $b TC-001
check "quit at once: nothing recorded or pushed" '[[ $rc != 0 && $before == $(remote rev-parse $b) ]] && has "nothing recorded"'
try 'p\nq\n' supernote-demo $b TC-001 TC-002
check "quit partway: not called passed" 'has "not everything was tested" && remote log -1 --format=%B $b | grep -q "TC-002: not finished"'
try 's\n' supernote-demo $b TC-001
check "skipped check: not called passed" 'has "not everything was tested"'

try '' supernote-demo $b
check "no cases: stops once installed" '[[ $rc == 0 ]] && has "Now follow the steps in the thread"'
try '' supernote-demo $b TC-999
check "unknown case: stops before building" '[[ $rc != 0 ]] && has "no test case TC-999" && ! has "Building"'
touch "$T/red"; try '' supernote-demo $b TC-001; rm "$T/red"
check "red automated tests: nothing built" '[[ $rc != 0 ]] && has "nothing was built" && ! has "== Building"'
touch "$T/offline"; try '' supernote-demo $b TC-001; rm "$T/offline"
check "no tablet: says how to reconnect" '[[ $rc != 0 ]] && has "turn sideloading off and on"'
echo stray > "$wt/stray"; try '' supernote-demo $b TC-001
check "uncommitted changes: refuses" '[[ $rc != 0 ]] && has "uncommitted changes"'
try '' --clean supernote-demo $b
check "clean refuses them too" '[[ $rc != 0 && -f "$wt/stray" ]]'; rm "$wt/stray"

git -C "$T/cloud" pull -q; echo late > "$T/cloud/late"; git -C "$T/cloud" add -A; git -C "$T/cloud" commit -qm late
cat > "$T/origin.git/hooks/pre-receive" <<'HOOK'
#!/bin/sh
[ -f "$T/raced" ] && exit 0
touch "$T/raced"; exit 1
HOOK
chmod +x "$T/origin.git/hooks/pre-receive"
try 'p\n' supernote-demo $b TC-001
check "push refused once: retries after taking GitHub's side" '[[ $rc == 0 && -f "$T/raced" ]] && has "All passed and pushed"'

echo 'export const BUILD_TAG = "1.0.0";' > "$T/cloud/supernote-demo/src/constants.ts"
git -C "$T/cloud" commit -qam tag; git -C "$T/cloud" pull -q --no-rebase --no-edit; git -C "$T/cloud" push -q
: > "$T/loads"; try 'n\ny\np\n' supernote-demo $b TC-001
check "app that can't report its version: asks" '[[ $rc == 0 ]] && has "All passed and pushed"'

git -C "$T/cloud" checkout -q main; git -C "$T/cloud" merge -q --squash $b >/dev/null; git -C "$T/cloud" commit -qm squash; git -C "$T/cloud" push -q origin main
touch "$T/offline"; try '' --clean supernote-demo $b; rm "$T/offline"
check "clean without tablet: does the rest and says so" 'has "tablet was not cleaned" && [[ ! -d "$wt" ]]'
try '' --clean supernote-demo $b
check "clean again with it: removes the builds" '[[ $rc == 0 && -z "$(ls "$T/tablet")" ]]'
check "clean keeps test logs, updates main, drops the branch" '[[ -f "$main/supernote-demo/test-logs/TC-001.log" && -f "$main/late" ]] && ! git -C "$main" show-ref -q --verify refs/heads/$b'
exit $failed
