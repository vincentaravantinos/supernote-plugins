# Method: Release

Run each pass separately — do not fold them together. Stop and wait after each.

| # | Step              | Role             | Instructions                                                                                                                                                                     |
|---|-------------------|------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 1 | Changelog review  | Technical Writer | Go through CHANGES.md: consistent, readable, not redundant. **Stop and wait.**                                                                                                   |
| 2 | Comment cleanup   | Developer        | Remove comments that don't earn their place (narrate the obvious, reference tasks, etc.). Keep only non-obvious WHY comments. **Stop and wait.**                                 |
| 3 | Coherence review  | Architect        | Read the code as a whole. Does it read as one design, not a pile of patches? **Stop and wait.**                                                                                  |
| 4 | Duplication audit | Architect        | Scan for duplicated or near-duplicated logic. Extract shared helpers; flag copy-paste drift. **Stop and wait.**                                                                  |
| 5 | Robustness review | Architect        | Review operation sequences for data-loss risk when a call fails mid-execution. Order mutations so an interruption leaves the note in the least-damaged state. **Stop and wait.** |
| 6 | User manual       | Technical writer | Ensure README.md is up to date: what the plugin does, how to install, how to use — written for the end user.                                                                     |
| 7 | Publish release   | Integrator       | Bump the version (CHANGES.md's `## Unreleased` heading → `## vX.Y.Z`; the plugin's own version metadata, e.g. `PluginConfig.json`'s `versionName`/`versionCode`). Rebuild so the artifact reflects the bump. Tag the commit and publish an actual GitHub Release with the built package attached as an asset — a version bump alone does **not** update it; any install link pointing at "latest release" is silently stale until a new Release is published with the new asset attached. Verify the "latest release" download link actually resolves to the new asset before considering this done. |
