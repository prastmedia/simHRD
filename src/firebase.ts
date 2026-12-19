import { collection, doc } from './lib/hrdDataClient';

export const APP_ID = 'hrd-mariadb';
export const FIREBASE_DB_INFO = {
  projectId: 'mariadb',
  firestoreDatabaseId: 'hrd',
  appId: APP_ID,
  rootPath: 'hrd_documents',
  storageNamespace: 'hrd_mariadb_v1',
} as const;

export function getRuntimeEnvironmentInfo(): {
  envLabel: 'Prototype AI Studio' | 'Production Deployment';
  isPrototype: boolean;
  hostname: string;
} {
  if (typeof window === 'undefined') {
    return { envLabel: 'Production Deployment', isPrototype: false, hostname: 'server' };
  }
  const hostname = window.location.hostname || 'unknown';
  const isPrototype =
    hostname.startsWith('ais-dev-') ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.includes('idx.google');
  return {
    envLabel: isPrototype ? 'Prototype AI Studio' : 'Production Deployment',
    isPrototype,
    hostname,
  };
}

export function generateUniqueDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 8)
      : Math.random().toString(36).substring(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}

export const getAppCollection = (collectionName: string) => collection(null, collectionName);
export const getAppDoc = (collectionName: string, docId: string) => doc(null, collectionName, docId);

export async function testFirestoreConnection(): Promise<'connected' | 'offline'> {
  try {
    const response = await fetch('/api/ready', { credentials: 'same-origin' });
    return response.ok ? 'connected' : 'offline';
  } catch {
    return 'offline';
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: { providerId?: string; email?: string }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: null,
      email: null,
      emailVerified: null,
      isAnonymous: null,
      tenantId: null,
      providerInfo: [],
    },
    operationType,
    path,
  };
  console.warn(`HRD database notice (operation: ${operationType}, path: ${path}): ${errInfo.error}.`);
}
