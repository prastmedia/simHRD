# HRD CasaOS + MariaDB Migration Plan

Status: implementation branch `migrasi-casaos-mariadb`  
Base: `main`  
Target runtime: CasaOS / Docker on ARM64 (aarch64), Node.js + Express, MariaDB 11.x.

## Non-negotiable compatibility rules

1. Do not modify payroll/business calculations in `src/utils.ts`, especially `calculatePayrollForPeriod()`, or rules in payroll/THR management components.
2. Keep employee fields and document identifiers stable. Store full employee JSON, including custom payroll fields, face samples, fingerprint metadata, and employee-specific overrides.
3. Keep attendance status strings, timestamps, record IDs, period keys, and deduction inheritance semantics unchanged.
4. Do not silently seed demo users or operational data on startup.
5. Keep biometric enrollment and verification fail-closed: missing model, invalid model checksum, invalid embeddings, ambiguous identity, or failed liveness must never create a successful attendance record.
6. Work only on this branch. Do not merge to `main` without explicit approval.

## Current source audit

### Existing data collections

The current Firestore namespace contains these document collections:

- `employees`
- `attendance`
- `periods`
- `users`
- `holidays`
- `overtime`
- `leave_categories`
- `leave_records`
- `mutations`
- `prestasi`
- `pelanggaran_sp`
- `jenis_potongan`
- `period_deductions`
- `biometric_audit_logs`
- `config` documents: `databaseStatus`, `masterLookups`, `companyProfile`, `workSchedule`, `payrollParameters`, and `direksiSecurity`.

The current app uses Firestore snapshots and document CRUD directly in `src/components/AppContext.tsx`. The current login also compares usernames/passwords in the browser after loading the `users` collection. This must be moved behind a server-side session boundary before the MariaDB API is considered production-safe.

### Payroll preservation boundary

`calculatePayrollForPeriod()` is the existing source of truth. It contains daily base salary, Alpha deductions, attendance incentive forfeiture, leave categories, BPJS dynamic and per-employee overrides, custom additions/deductions, late penalties, manual payroll components, and inherited period deductions. Migration work must preserve its output exactly for identical inputs. The function and payroll configuration rules are treated as protected code.

### Biometric acceptance and security limitations

The SFace ONNX model is fetched from a pinned OpenCV Zoo revision during the Docker/CI build and its exact byte size and SHA-256 are verified before packaging. The browser engine also verifies the downloaded model and tensor contract before use. A missing or mismatched model must fail closed.

The current passive PAD is explicitly heuristic, not a validated neural anti-spoofing model. Active challenge-response (blink/head turn/mouth) helps reject static printed photos but is not a complete defense against video replay, virtual cameras, or a compromised client.

**Important server trust boundary:** the current `/api/attendance/verify-sync` endpoint validates the client-submitted liveness flag, similarity score, and client-generated SHA-256 payload hash, then reserves a durable anti-replay nonce in MariaDB. A browser-generated hash is not a digital signature, and the server cannot independently prove that the camera, SFace inference, or liveness challenge actually ran. An attacker controlling the browser can forge those fields. Therefore the endpoint currently provides integrity/anti-replay checks against accidental or in-transit changes, not cryptographic biometric attestation. Do not describe this as server-verified face identity or approve it as a high-assurance biometric control until a trusted attestation design is implemented and tested.

## Target persistence design

Initial compatibility target: a MariaDB document store that preserves the existing Firestore collection/document shape without changing business logic. A table keyed by `collection_name` + `document_id` stores the complete JSON document and timestamps. This avoids destructive schema flattening of employee/payroll/biometric records during the first migration. Relational indexes and reporting views can be added later without changing the canonical JSON payload.

All browser reads/writes must go through Express API routes. MariaDB credentials remain server-only and are never shipped to Vite/browser bundles. The app must not connect directly to MariaDB.

## Deployment requirements

- Multi-architecture Node image supporting linux/arm64.
- App listens on `0.0.0.0:3000`.
- MariaDB remains on the existing internal Docker network; do not publish port 3306 to the public host.
- Persistent database volume stays managed by the existing MariaDB service.
- Health endpoint checks both HTTP process and database connectivity.
- Secrets supplied through CasaOS/Docker environment, never committed to Git.
- Startup must fail clearly when required database configuration is missing.

## Implementation sequence and acceptance gates

1. Add MariaDB schema, API repository layer, session authentication, and a Firestore-compatible adapter for the existing app data calls.
2. Remove Firebase/Firestore runtime dependencies and configuration only after all data paths are served by the MariaDB API.
3. Add ARM64-compatible Docker build/deployment files and health checks.
4. Restore the official SFace ONNX artifact, verify checksum and ONNX tensor contract, then run biometric tests.
5. Add payroll regression fixtures and compare every payroll summary field before/after migration for identical fixtures. No payroll calculation changes are permitted.
6. Run lint, unit tests, production build, and container build. Deploy to CasaOS only after all gates pass.

## Data handling

The user previously stated there is no existing HRD dataset to migrate. Keep the deployment schema ready for import/restore, but do not invent or seed employee, attendance, or payroll records. Backup/restore compatibility must retain all current exported JSON properties.
