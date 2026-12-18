import mysql, { type Pool } from 'mysql2/promise';

let pool: Pool | null = null;

function getDatabaseConfig() {
  const host = process.env.DB_HOST;
  const database = process.env.DB_NAME;
  const user = process.env.DB_USER;
  const password = process.env.DB_PASSWORD;

  if (!host || !database || !user || !password) {
    return null;
  }

  const port = Number(process.env.DB_PORT || 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('DB_PORT must be a valid TCP port');
  }

  return { host, port, database, user, password };
}

/**
 * Lazy MariaDB pool. No connection is attempted at import time so local
 * development can still start while the database is not configured.
 */
export function getDatabasePool(): Pool {
  if (pool) return pool;

  const config = getDatabaseConfig();
  if (!config) {
    throw new Error('MariaDB is not configured: set DB_HOST, DB_NAME, DB_USER and DB_PASSWORD');
  }

  pool = mysql.createPool({
    ...config,
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_POOL_SIZE || 5),
    queueLimit: 20,
    enableKeepAlive: true,
    charset: 'utf8mb4',
    timezone: 'Z',
    decimalNumbers: true,
  });

  return pool;
}

export async function checkDatabaseReady(): Promise<boolean> {
  try {
    const db = getDatabasePool();
    await db.query('SELECT 1');
    return true;
  } catch (error) {
    console.error('MariaDB readiness check failed:', error instanceof Error ? error.message : 'unknown error');
    return false;
  }
}

export async function closeDatabasePool(): Promise<void> {
  if (!pool) return;
  const activePool = pool;
  pool = null;
  await activePool.end();
}
