import fs from 'node:fs/promises';
import path from 'node:path';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const required = ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Missing required database environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

const migrationPath = path.resolve(process.cwd(), 'database/migrations/001_create_document_store.sql');
const sql = await fs.readFile(migrationPath, 'utf8');

const connection = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  charset: 'utf8mb4',
  multipleStatements: true,
});

try {
  await connection.query(sql);
  console.log('HRD MariaDB migration 001 applied successfully.');
} finally {
  await connection.end();
}
