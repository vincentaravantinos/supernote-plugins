#!/usr/bin/env bash
# Take a branch from build to recorded test result, on the Mac with the
# tablet plugged in, without a Claude session (PCR-013).
# Usage: scripts/try-branch.sh <app-folder> <branch> [TC-NNN ...]
#          own worktree, npm test, stamped build, wait for the install,
#          check the installed version, run the cases, push the results.
#          Without cases it stops once the build is installed.
#        scripts/try-branch.sh --clean <app-folder> <branch>
#          once merged or dropped: removes the branch's builds from the
#          tablet and its worktree, and brings the main folder up to date.
# Must run on macOS's bash 3.2. Tests: scripts/try-branch.test.sh
set -euo pipefail

say()  { printf '\n== %s\n' "$*"; }
die()  { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }
usage="usage: scripts/try-branch.sh [--clean] <app-folder> <branch> [TC-NNN ...]"

tablet_connected() { [[ "$(adb get-state 2>/dev/null)" == "device" ]]; }

need_tablet() {
  command -v adb >/dev/null || die "adb is not installed or not on the PATH."
  until tablet_connected; do
    echo
    echo "The Mac doesn't see the tablet. Plug it in. After a tablet restart:"
    echo "unplug and replug the cable, then turn sideloading off and on in Settings."
    read -r -p "Press Enter to try again. " _ || die "no tablet."
  done
}

# Puts the branch, up to date with GitHub, in its worktree ($wt).
prepare_worktree() {
  git fetch -q origin "+refs/heads/$branch:refs/remotes/origin/$branch" || die "can't fetch $branch from GitHub."
  if [[ ! -d "$wt" ]]; then
    git worktree prune
    if git show-ref -q --verify "refs/heads/$branch"; then
      git worktree add -q "$wt" "$branch"
    else
      git worktree add -q --track -b "$branch" "$wt" "origin/$branch"
    fi
  fi
  [[ "$(git -C "$wt" rev-parse --abbrev-ref HEAD)" == "$branch" ]] || die "$wt is not on $branch."
  [[ -z "$(git -C "$wt" status --porcelain)" ]] || die "$wt has uncommitted changes. Ask the thread to look at them."
  take_remote || die "the Mac's copy of $branch conflicts with GitHub's. Ask the thread to sort it out."
}

# Merges GitHub's side: the Mac may hold results that were never pushed.
take_remote() {
  git -C "$wt" merge -q --no-edit "origin/$branch" || { git -C "$wt" merge --abort; return 1; }
}

# npm ci only when the lock file changed since the last time.
install_packages() {
  local lock; lock="$(git hash-object package-lock.json)"
  [[ "$(cat node_modules/.try-branch-lock 2>/dev/null)" == "$lock" ]] && return 0
  npm ci --no-audit --no-fund
  echo "$lock" > node_modules/.try-branch-lock
}

# The version the tablet last loaded, from the plugin's own start-up line
# "[<Plugin>] init build=<version>".
loaded_version() {
  { grep -F "[$plugin] init build=" "$tmp/logcat" || true; } | tail -1 | sed 's/.*init build=//' | tr -d "\r'\""
}

wait_for_install() {
  local version="$1" answer seen reported="" t
  adb logcat -v time -T 1 > "$tmp/logcat" 2>/dev/null &
  logcat_pid=$!
  say "Install the build on the tablet"
  echo "1. Settings → Apps → Plugins → Add Plugin → $file → Install"
  echo "2. Check that the plugin list shows version $version"
  echo "3. Open a note"
  # Apps with a hand-written BUILD_TAG can't report the stamped version.
  if ! grep -q "BUILD_TAG = versionName" src/constants.ts 2>/dev/null; then
    until [[ "${answer:-}" == "y" ]]; do
      printf 'Type y once the list shows exactly that version: '
      read -r answer || die "install not confirmed."
    done
    return 0
  fi
  echo
  echo "Waiting for the tablet to load it. This goes on by itself."
  echo "(If nothing happens a minute after opening the note: type y and Enter"
  echo "if the list shows exactly that version.)"
  while true; do
    seen="$(loaded_version)"
    if [[ "$seen" == "$version" ]]; then echo "The tablet runs $version."; return 0; fi
    if [[ -n "$seen" && "$seen" != "$reported" ]]; then
      echo "The tablet still runs $seen. Install $file, then open a note."
      reported="$seen"
    fi
    answer=""; t=$SECONDS
    # bash 3.2 can't tell a read timeout from closed input: pause if it
    # came back at once.
    if ! read -r -t 2 answer && [[ $SECONDS == "$t" ]]; then sleep 1; fi
    if [[ "$answer" == "y" ]]; then
      if [[ -z "$seen" ]]; then return 0; fi
      echo "Not accepted: the tablet last loaded $seen."
    fi
  done
}

# Runs the cases; fills $results, $verdict (passed / failed / unfinished)
# and $recorded (at least one case fully answered).
run_cases() {
  local tc line version="$1"; shift
  results=""; verdict="passed"; recorded=""
  for tc in "$@"; do
    say "Test case $tc"
    # TEST_BUILD: the runner clears logcat, and the start-up line with it.
    TEST_BUILD="$version" node scripts/run-tests.js --case "$tc" | tee "$tmp/run" || true
    # The runner's own summary, not TEST_CASES.md: after quitting early
    # the file still shows the previous run's result.
    line="$(grep -E '^[0-9]+ case\(s\) fully recorded' "$tmp/run" || true)"
    if [[ "$line" != "1 case(s)"* ]]; then
      results="$results$tc: not finished"$'\n'
      if [[ "$verdict" == "passed" ]]; then verdict="unfinished"; fi
      return 0
    fi
    recorded=1
    if [[ "$line" != *" 0 failed"* ]]; then
      results="$results$tc: FAIL"$'\n'; verdict="failed"
    elif [[ "$line" != *" 0 skipped"* || "$line" == *" 0 check(s) passed"* ]]; then
      results="$results$tc: not all checks answered"$'\n'
      if [[ "$verdict" == "passed" ]]; then verdict="unfinished"; fi
    else
      results="$results$tc: pass"$'\n'
    fi
  done
}

# Commits even if TEST_CASES.md is unchanged (same result, same day): the
# commit records that this build was tested.
push_results() {
  git -C "$wt" commit -q --allow-empty --only "$app/TEST_CASES.md" \
    -m "${app#supernote-}: on-device results on $1" -m "$results"
  if ! git -C "$wt" push -q -u origin "$branch"; then
    git fetch -q origin "+refs/heads/$branch:refs/remotes/origin/$branch" && take_remote \
      && git -C "$wt" push -q -u origin "$branch" \
      || die "results are saved on the Mac but not on GitHub. To push them, run:
cd \"$wt\" && git push -u origin $branch"
  fi
}

try_branch() {
  local tc version
  need_tablet
  say "Getting $branch"
  prepare_worktree
  [[ -f "$wt/$app/PluginConfig.json" ]] || die "no app $app on $branch."
  cd "$wt/$app"
  for tc in "$@"; do
    [[ -f scripts/run-tests.js ]] || die "$app has no test runner: leave out the test cases."
    grep -qx "id: $tc" TEST_CASES.md || die "no test case $tc in $app/TEST_CASES.md on $branch."
  done

  say "Installing packages and running the automated tests"
  install_packages
  npm test || die "the automated tests fail on $branch. Tell the thread; nothing was built."

  say "Building"
  "$wt/scripts/build-branch.sh" "$app" 2>&1 | tee "$tmp/build" || die "the build failed. Paste the last lines above into the thread."
  version="$(sed -n 's/.*shows version //p' "$tmp/build")"
  file="$(sed -n 's/^On tablet: .*\///p' "$tmp/build")"
  [[ -n "$version" && -n "$file" ]] || die "the build did not reach the tablet. Check the cable and run the same command again."
  plugin="$(node -p "JSON.parse(fs.readFileSync('PluginConfig.json','utf8').replace(/^\uFEFF/,'')).pluginKey")"

  wait_for_install "$version"
  stop_logcat
  if [[ $# -eq 0 ]]; then
    say "Installed: $version. Now follow the steps in the thread."
    return 0
  fi

  run_cases "$version" "$@"
  if [[ -z "$recorded" && -z "$(git -C "$wt" status --porcelain)" ]]; then
    die "nothing recorded. Run the same command again to test."
  fi
  say "Pushing the results"
  push_results "$version"
  printf '\n%s' "$results"
  case "$verdict" in
    passed)     say "All passed and pushed. Give the thread's test request a 👍." ;;
    failed)     say "Results pushed. Write \"some test failed\" in the thread. Logs: $wt/$app/test-logs" ;;
    unfinished) say "Results pushed, but not everything was tested. Run the same command again, or tell the thread why." ;;
  esac
}

clean_branch() {
  local left=""
  say "Cleaning up $branch"
  if command -v adb >/dev/null && tablet_connected; then
    scripts/build-branch.sh --clean "$app" "$branch" || left=1
  else
    left=1
  fi
  if [[ -d "$wt" ]]; then
    [[ -z "$(git -C "$wt" status --porcelain)" ]] || die "$wt has uncommitted changes; nothing removed there. Ask the thread to look at them."
    if [[ -d "$wt/$app/test-logs" ]]; then
      mkdir -p "$app/test-logs"
      cp -Rp "$wt/$app/test-logs/." "$app/test-logs/"
      echo "Test logs kept in $main/$app/test-logs"
    fi
    git worktree remove "$wt"
    echo "Removed $wt"
  fi
  git fetch -q origin main
  # Drop the local branch only if GitHub has all of it: a later branch of
  # the same name must not start from this one's old commits.
  if git show-ref -q --verify "refs/heads/$branch"; then
    if git merge-base --is-ancestor "$branch" origin/main || \
       git merge-base --is-ancestor "$branch" "origin/$branch" 2>/dev/null; then
      git branch -q -D "$branch"
    else
      echo "Kept the local branch $branch: it has commits that are not on GitHub."
    fi
  fi
  [[ "$(git rev-parse --abbrev-ref HEAD)" == "main" ]] || die "$main is not on main, so it was not updated."
  git merge -q --ff-only origin/main || die "$main could not be updated (see above)."
  echo "$main is up to date"
  if [[ -n "$left" ]]; then
    say "The tablet was not cleaned (not connected). Plug it in and run the same command again."
  else
    say "Done."
  fi
}

stop_logcat() {
  [[ -n "$logcat_pid" ]] || return 0
  kill "$logcat_pid" 2>/dev/null || true
  wait "$logcat_pid" 2>/dev/null || true
  logcat_pid=""
}

# In a function so bash has read the whole file before --clean updates it.
main() {
  local clean=""
  if [[ "${1:-}" == "--clean" ]]; then clean=1; shift; fi
  [[ $# -ge 2 ]] || { echo "$usage" >&2; exit 2; }
  app="${1%/}"; branch="$2"; shift 2
  [[ "$branch" != "main" ]] || die "main is tested from the main folder (testing.md), not with this script."
  main="$(git -C "$(dirname "$0")" worktree list --porcelain | sed -n '1s/^worktree //p')"
  cd "$main"
  # Same short name as build-branch.sh.
  short="${branch##*/}"; short="${short#project-thread-}"
  wt="$(dirname "$main")/supernote-plugins-wt/$short"
  tmp="$(mktemp -d)"; logcat_pid=""
  trap 'stop_logcat; rm -rf "$tmp"' EXIT
  if [[ -n "$clean" ]]; then clean_branch; else try_branch "$@"; fi
}

main "$@"; exit
