# MariaDB Migration Contract — Preserve Existing HRD Behavior

Branch: `migrasi-casaos-mariadb`

## Purpose

Define the compatibility boundary before replacing the browser's direct Firestore access. This is an implementation contract, not a claim that the migration is complete.

## Non-negotiable business-logic boundary

- Do not edit `src/utils.ts` or `calculatePayrollForPeriod()` as part of the database migration.
- Do not change payroll inputs, formulas, rounding, date boundaries, attendance classification, incentive forfeiture, overtime, BPJS, employee overrides, custom additions/deductions, period deduction inheritance, THR, or management payroll rules.
- Preserve existing document payloads as JSON. Do not rename, flatten, coerce, or silently discard fields during the first migration.
- Do not seed demo/default records into the production database.
- No existing HRD data was declared for transfer; still, migration tooling must never delete or overwrite data implicitly.

## Current browser-side compatibility surface

The current `AppContext.tsx` directly imports Firestore primitives and uses:
- `onSnapshot` for live collection and configuration subscriptions;
- `getDocs` for collection reads;
- `setDoc` with merge semantics for writes;
- `deleteDoc` for deletes;
- snapshot/document behavior including `exists()`, `data()`, `forEach()`, `docs`, `empty`, `id`, and `ref`.

The replacement must provide an authenticated API-backed repository/adapter with equivalent observable behavior where the UI relies on it. Writes must be awaited or surfaced as errors; the adapter must not report success before the server confirms persistence. Real-time updates may initially use polling or Server-Sent Events, but must not create duplicate writes or stale overwrite races.

## Data namespace to preserve

The current application uses the Firestore namespace `apps/90c2ae10-e03c-463d-aa12-950c4630a6bd`. The MariaDB document store should preserve collection + document ID + complete JSON payload. Known operational collections/config documents include:

- Collections: employees, attendance, periods, users, holidays, overtime, leave_categories, leave_records, mutations, prestasi, pelanggaran_sp, jenis_potongan, period_deductions, biometric_audit_logs.
- Config documents: databaseStatus, masterLookups, companyProfile, workSchedule, payrollParameters, direksiSecurity.

Before cutover, compare this inventory against every Firestore reference in the source tree.

## Authentication and authorization requirements

- Remove browser-side password comparison against a downloaded users collection.
- Never expose password hashes or raw passwords in collection API responses.
- Authenticate through a server endpoint and an opaque random session token in an HttpOnly cookie.
- Store only a cryptographic hash of the session token in `hrd_sessions`; enforce expiry and revocation.
- Use SameSite cookie protection, production Secure cookies, and CSRF/origin protections for state-changing requests.
- Enforce role/permission checks on the server for every read/write operation; hiding UI controls is not authorization.
- Do not silently trust `hr_is_authenticated` or `hr_kra_current_user` localStorage values as proof of identity.
- Legacy plaintext passwords, if any, must be migrated through a controlled password-reset/re-hash flow; never copy them into the new database as plaintext.

## Biometric security boundary

- Missing or invalid SFace ONNX model must remain fail-closed.
- Do not lower face-match thresholds or bypass liveness to make devices appear to work.
- The existing offline sync verifier currently holds anti-replay nonces in process memory; this is not sufficient for multi-process/restart-safe production anti-replay. Persist nonce/transaction uniqueness in MariaDB before treating offline sync as production-ready.
- Do not treat Gemini image interpretation as a substitute for validated biometric matching or presentation-attack detection.

## Deployment requirements

- CasaOS ARM64-compatible image.
- Join existing external Docker network `prastmedia_db_network`; MariaDB host is expected to be `mariadb` on port 3306.
- No public MariaDB port.
- Use dedicated least-privilege database user and database `hrd`.
- Secrets supplied only through environment/secret files; never commit credentials.
- Health check should distinguish process liveness from MariaDB readiness.

## Required acceptance checks before deployment

1. TypeScript/lint and production build pass in CI.
2. MariaDB schema applies cleanly on an empty database.
3. Authentication, session expiry, logout/revocation, authorization and CSRF tests pass.
4. CRUD and configuration tests cover every collection/document listed above.
5. Payroll regression tests compare full serialized outputs from the unchanged `calculatePayrollForPeriod()` against a baseline fixture set.
6. Biometric model verifier and ONNX inference tests pass with the exact expected model artifact.
7. Offline attendance replay tests pass across process restart and duplicate concurrent submissions.
8. Only after all checks pass should the CasaOS compose template be considered deployable.

## Current known blockers

- Browser code is still coupled to Firebase SDK in `src/firebase.ts` and `src/components/AppContext.tsx`.
- `AppContext.tsx` currently authenticates by comparing a username/password from the in-memory users array and persists an authenticated boolean in localStorage.
- No MariaDB driver or completed API-backed repository is installed yet.
- The SFace model file is absent from the checked repository tree; the verifier intentionally fails closed until the correct artifact is supplied.
- The compose file is a template only; it must not be deployed until the server database/auth implementation exists.
