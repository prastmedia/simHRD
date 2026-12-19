-- HRD MariaDB document store.
-- Preserve the existing Firestore collection/document payload shape during migration.
-- Execute against the dedicated HRD database using a restricted application DB user.

CREATE TABLE IF NOT EXISTS hrd_documents (
  collection_name VARCHAR(80) NOT NULL,
  document_id VARCHAR(191) NOT NULL,
  payload JSON NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (collection_name, document_id),
  INDEX idx_hrd_documents_updated_at (updated_at),
  INDEX idx_hrd_documents_collection_updated (collection_name, updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reserved for server-side opaque sessions. Store only SHA-256 token hashes, never raw tokens.
CREATE TABLE IF NOT EXISTS hrd_sessions (
  session_id CHAR(64) NOT NULL,
  user_id VARCHAR(191) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_seen_at TIMESTAMP(3) NULL,
  PRIMARY KEY (session_id),
  INDEX idx_hrd_sessions_user_id (user_id),
  INDEX idx_hrd_sessions_expires_at (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- No employee, user, attendance, payroll, or configuration rows are seeded here.

-- Persistent anti-replay registry for offline biometric attendance sync.
-- Nonces are hashed before storage; unique constraint protects across restarts
-- and multiple application replicas.
CREATE TABLE IF NOT EXISTS hrd_used_nonces (
  nonce_hash CHAR(64) NOT NULL,
  transaction_id VARCHAR(191) NOT NULL,
  payload_hash CHAR(64) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (nonce_hash),
  UNIQUE KEY uq_hrd_used_nonces_transaction (transaction_id),
  INDEX idx_hrd_used_nonces_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Upgrade an earlier anti-replay table created before payload binding was added.
ALTER TABLE hrd_used_nonces ADD COLUMN IF NOT EXISTS payload_hash CHAR(64) NULL AFTER transaction_id;
