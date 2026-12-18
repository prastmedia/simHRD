import type { Pool, RowDataPacket } from 'mysql2/promise';
import { getDatabasePool } from './db.ts';

const COLLECTION_PATTERN = /^[a-z][a-z0-9_]{0,79}$/;
const DOCUMENT_ID_MAX_LENGTH = 191;

interface DocumentRow extends RowDataPacket {
  document_id: string;
  payload: unknown;
}

export interface StoredDocument<T = Record<string, unknown>> {
  id: string;
  data: T;
}

function validateKey(collectionName: string, documentId?: string): void {
  if (!COLLECTION_PATTERN.test(collectionName)) {
    throw new Error('Invalid collection name');
  }
  if (documentId !== undefined &&
      (!documentId || documentId.length > DOCUMENT_ID_MAX_LENGTH)) {
    throw new Error('Invalid document id');
  }
}

function decodePayload(value: unknown): Record<string, unknown> {
  if (typeof value === 'string') return JSON.parse(value);
  if (Buffer.isBuffer(value)) return JSON.parse(value.toString('utf8'));
  if (value && typeof value === 'object') return value as Record<string, unknown>;
  throw new Error('Stored document payload is invalid');
}

function mergeFirestoreStyle(
  current: Record<string, unknown>,
  incoming: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...current };
  for (const [key, value] of Object.entries(incoming)) {
    const oldValue = result[key];
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      oldValue !== null &&
      typeof oldValue === 'object' &&
      !Array.isArray(oldValue)
    ) {
      result[key] = mergeFirestoreStyle(
        oldValue as Record<string, unknown>,
        value as Record<string, unknown>
      );
    } else {
      // Arrays replace arrays; null remains a stored null (not a delete marker).
      result[key] = value;
    }
  }
  return result;
}

export class MariaDbDocumentStore {
  constructor(private readonly pool: Pool = getDatabasePool()) {}

  async list<T = Record<string, unknown>>(collectionName: string): Promise<StoredDocument<T>[]> {
    validateKey(collectionName);
    const [rows] = await this.pool.execute<DocumentRow[]>(
      'SELECT document_id, payload FROM hrd_documents WHERE collection_name = ? ORDER BY document_id',
      [collectionName]
    );
    return rows.map(row => ({ id: row.document_id, data: decodePayload(row.payload) as T }));
  }

  async get<T = Record<string, unknown>>(
    collectionName: string,
    documentId: string
  ): Promise<StoredDocument<T> | null> {
    validateKey(collectionName, documentId);
    const [rows] = await this.pool.execute<DocumentRow[]>(
      'SELECT document_id, payload FROM hrd_documents WHERE collection_name = ? AND document_id = ? LIMIT 1',
      [collectionName, documentId]
    );
    const row = rows[0];
    return row ? { id: row.document_id, data: decodePayload(row.payload) as T } : null;
  }

  async set(
    collectionName: string,
    documentId: string,
    payload: Record<string, unknown>,
    merge = false
  ): Promise<void> {
    validateKey(collectionName, documentId);
    if (!payload || Array.isArray(payload) || typeof payload !== 'object') {
      throw new Error('Document payload must be a JSON object');
    }

    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      if (!merge) {
        await connection.execute(
          `INSERT INTO hrd_documents (collection_name, document_id, payload)
           VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE payload = VALUES(payload), updated_at = CURRENT_TIMESTAMP(3)`,
          [collectionName, documentId, JSON.stringify(payload)]
        );
      } else {
        // Insert a placeholder row first so concurrent first writes serialize on
        // the composite primary key before reading and merging the current value.
        await connection.execute(
          'INSERT IGNORE INTO hrd_documents (collection_name, document_id, payload) VALUES (?, ?, ?)',
          [collectionName, documentId, JSON.stringify({})]
        );
        const [rows] = await connection.execute<DocumentRow[]>(
          'SELECT document_id, payload FROM hrd_documents WHERE collection_name = ? AND document_id = ? FOR UPDATE',
          [collectionName, documentId]
        );
        const merged = mergeFirestoreStyle(decodePayload(rows[0].payload), payload);
        await connection.execute(
          'UPDATE hrd_documents SET payload = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE collection_name = ? AND document_id = ?',
          [JSON.stringify(merged), collectionName, documentId]
        );
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async delete(collectionName: string, documentId: string): Promise<boolean> {
    validateKey(collectionName, documentId);
    const [result] = await this.pool.execute(
      'DELETE FROM hrd_documents WHERE collection_name = ? AND document_id = ?',
      [collectionName, documentId]
    );
    return (result as { affectedRows?: number }).affectedRows === 1;
  }
}

let store: MariaDbDocumentStore | null = null;

export function getDocumentStore(): MariaDbDocumentStore {
  if (!store) store = new MariaDbDocumentStore();
  return store;
}
