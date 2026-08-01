# Scope

## Included

Only seven modules are commercial product scope: Today; Attendance; Exceptions and Leave; Calendar and Policy; Payroll; People and Contract Vault; Audit, Reports and Staff Self-Service.

Supporting capabilities include authentication, tenant selection, branches, roles/capabilities, onboarding, notifications, subscriptions, support sessions, PWA/Tauri packaging, the optional timestamp bridge, observability, backup, and release operations.

## Explicitly excluded

Student information, admissions, enrollment, timetables for learners, curriculum, examinations, grading, learning content, fees, parent communication, transport routing, library, hostel, procurement, accounting general ledger, and money movement are excluded. Integration adapters may link to other systems without turning PrincipalDesk into them.

## Offline boundary

Attendance timestamp capture can queue locally. Read-only cached shell content may remain visible. Payroll generation/approval/lock/payment, policy activation, role changes, support approval, staff imports, and destructive actions require authoritative online validation.
