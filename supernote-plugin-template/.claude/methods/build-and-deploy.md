# Method: Build and deploy

| # | Step              | Role       | Instructions                                                                                                                                                                                            |
|---|-------------------|------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 1 | Build             | Developer  | Run `./buildPlugin.sh`. Also run any relevant static analysis (e.g. TypeScript type check) and `npm test` if the project has one.                                                                                                             |
| 2 | Install on device | Integrator | Tell the user to install on-device: Settings → Apps → Plugins → Add Plugin → pick the file → Install. This is the only step that re-extracts the new bundle — pushing the `.snplg` alone does not load it. |
