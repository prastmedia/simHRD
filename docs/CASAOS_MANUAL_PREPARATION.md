# CasaOS + MariaDB deployment preparation

Status: migration implementation in progress. Server-side MariaDB authentication,
a role-restricted document API, and persistent anti-replay storage are now present
on the migration branch. Do not deploy as the operational HRD service until
end-to-end authorization, biometric verification, payroll regression, and ARM64
release checks have passed.

## Existing host assumptions

- CPU architecture: ARM64 / aarch64.
- Existing MariaDB container is attached to Docker network
  `prastmedia_db_network`.
- Existing MariaDB service is expected to resolve as `mariadb` on that network.
- Keep MariaDB data on its existing persistent HDD volume. Do not recreate or
  remove the existing database container or volume for this migration.

## 1. Create a dedicated HRD database and user

Run as a MariaDB administrator, using a local MariaDB shell or phpMyAdmin SQL tab.
Choose a new strong password and do not reuse the MariaDB root password.

```sql
CREATE DATABASE IF NOT EXISTS hrd
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'hrd_app'@'%'
  IDENTIFIED BY 'REPLACE_WITH_A_LONG_RANDOM_PASSWORD';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX
  ON hrd.* TO 'hrd_app'@'%';

FLUSH PRIVILEGES;
```

Replace the sample password before running the SQL. Do not send the password in
chat or commit it to GitHub. The application user must not be granted global
administrative privileges.

If the MariaDB server restricts network access, verify that the existing
`prastmedia_db_network` is shared with the HRD container. Do not expose port
3306 publicly.

## 2. Deployment variables (keep private)

The final deployment will need these variables in the CasaOS/Compose environment:

- `DB_HOST=mariadb`
- `DB_PORT=3306`
- `DB_NAME=hrd`
- `DB_USER=hrd_app`
- `DB_PASSWORD=<the password created above>`
- `HRD_BOOTSTRAP_ADMIN_USERNAME=<initial administrator username>` (first startup only)
- `HRD_BOOTSTRAP_ADMIN_PASSWORD=<strong password, at least 14 characters>` (first startup only)
- `HRD_BOOTSTRAP_ADMIN_NAME=<administrator display name>` (optional)

Generate a session secret on a trusted machine with:

```bash
openssl rand -hex 32
```

Do not publish the generated value, put it in Git, or paste it into this chat.
The session secret is not yet consumed by a completed authentication service;
it is listed here so it can be provisioned once, safely, when that service is
ready.

## 3. Migration command (only after application release approval)

The repository contains an idempotent schema migration command:

```bash
npm run db:migrate
```

It requires the DB_* variables above and creates the HRD document, session, and
anti-replay tables. Run it only after the release candidate is approved and
before starting the application. The current migration creates empty tables;
it does not import or seed employee or payroll data.

## 4. Important safety rules

- Do not point HRD at the SIMPRO database or reuse SIMPRO tables.
- Do not delete, recreate, or move the existing MariaDB data volume.
- Do not deploy the current branch as a production HRD service yet.
- Do not use the old prototype `admin/admin` credential in production.
- The browser login now uses the MariaDB-backed server session, and AppContext reads/writes through the authenticated MariaDB API adapter. The migration is still not production-approved: end-to-end testing, fine-grained permission review, biometric server verification, payroll regression, and ARM64 image publication remain outstanding.
- Do not copy plaintext legacy passwords into MariaDB. New or reset account passwords are hashed server-side.
- Do not change payroll formulas or employee-specific salary configuration.
