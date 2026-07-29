# Windows release

Prerequisites are Rust stable, Microsoft C++ Build Tools/Windows SDK, WebView2, Node/pnpm, and the organization’s code-signing certificate supplied through protected CI secrets or hardware-backed signing.

```bash
pnpm --filter @nizamhq/web build
pnpm --filter @nizamhq/tauri validate
pnpm --filter @nizamhq/tauri build:native
```

Version `package.json`, Tauri config, Cargo package, and changelog together. CI produces MSI and NSIS artifacts, signs executables/installers, calculates SHA-256 hashes, scans them, and attaches them to an approved release. Never commit PFX files or passwords.

The first release uses organization-managed distribution. A signed updater is prepared with a public verification key embedded in the app and private signing key held only in CI; enable it only after endpoint, rollback, staged rollout, and forced-security-update policies are approved.

Rollback means halting rollout, revoking a bad updater manifest, redistributing the last signed artifact, and verifying its compatibility with the already-deployed database schema. Installed offline attendance queues must survive an application update.
