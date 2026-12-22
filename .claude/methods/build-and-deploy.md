# Method: Build and deploy

**Default: the user runs both steps with one command.** Run `npm test`,
`node scripts/check-records.js` and the static analysis (e.g. TypeScript
type check) yourself, push the
branch, then give the user the `scripts/try-branch.sh` command (CLAUDE.md,
"Branches, builds and the tablet"), with the test cases to run, if any.
It builds, says what to install, and checks the installed version. The
table below is for a Claude session already working on the Mac.

| # | Step              | Role       | Instructions                                                                                                                                                                                            |
|---|-------------------|------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 1 | Build             | Developer  | In the branch's own worktree (CLAUDE.md, "Branches, builds and the tablet"), run `scripts/build-branch.sh <app>` from the repo root — never `./buildPlugin.sh` directly. Also run any relevant static analysis (e.g. TypeScript type check) and `npm test` if the project has one.                                                                                                             |
| 2 | Install on device | Integrator | Tell the user to install on-device: Settings → Apps → Plugins → Add Plugin → pick the stamped file the script printed → Install. Name the version the user must then see in the plugin list; a different version means the wrong build is installed. This is the only step that re-extracts the new bundle — pushing the `.snplg` alone does not load it. |
