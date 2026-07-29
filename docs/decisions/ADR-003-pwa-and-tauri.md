# ADR-003: Shared PWA and Tauri application

Status: accepted · 2026-07-30

## Decision

Use one React/Vite application as responsive web/PWA and the frontend for Tauri 2 Windows/Android packages. PWA works independently.

## Rationale

One interface reduces product drift while Tauri enables managed distribution and future native integrations. The stable `vite-plugin-pwa` selected during implementation supports Vite through major 7, so Vite `7.3.6` is pinned instead of incompatible Vite 8. Tauri CLI `2.11.4` and Rust crate `2.11.5` are pinned from current official releases.

## Consequences

Native permissions stay minimal; the webview contains no service key. Windows/Android signing is an external release prerequisite. iOS/macOS remain architecturally possible but are not release-one deliverables.
