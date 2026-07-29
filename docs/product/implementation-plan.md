# Implementation plan and evidence gates

The build is organized as vertical slices: foundation; people/policy; attendance; exceptions/leave; payroll; reports/audit/platform; installable apps/device bridge; hardening/release.

Each slice must include user flow, schema, RLS, tests, error/loading/empty states, and a build check. A later slice may extend an earlier migration but must not move authorization into the client.

Release evidence is collected from:

- frozen dependency installation and lockfile review;
- strict TypeScript, ESLint, Vitest, and production build;
- SQL migration reset and pgTAP isolation tests;
- Python pytest and lint;
- Playwright desktop/mobile workflows with axe;
- Tauri configuration inspection and signed-platform build jobs;
- staging smoke tests, backup restore drill, and production checklist.

External credentials and signing certificates are the only expected deployment-time blockers.
