import { initializeApp } from 'firebase/app';
import { initializeFirestore, collection, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// Unified Cloud Firestore instance shared between AI Studio Prototype and Production Deployment
// Uses force long polling to guarantee reliable real-time sync across iframe/proxy & production origins
export const db = initializeFirestore(
  app,
  {
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true,
  },
  firebaseConfig.firestoreDatabaseId
);

// Fixed shared namespace so Prototype AI Studio and Production Deployment always read/write the exact same collections
export const APP_ID = '90c2ae10-e03c-463d-aa12-950c4630a6bd';

export const FIREBASE_DB_INFO = {
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
  appId: APP_ID,
  rootPath: `apps/${APP_ID}`,
  storageNamespace: `${firebaseConfig.firestoreDatabaseId}_${APP_ID}`,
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

// Collision-resistant document ID generator to prevent write conflicts when Prototype & Production are used concurrently
export function generateUniqueDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 8)
      : Math.random().toString(36).substring(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}

export const getAppCollection = (collectionName: string) => collection(db, 'apps', APP_ID, collectionName);
export const getAppDoc = (collectionName: string, docId: string) => doc(db, 'apps', APP_ID, collectionName, docId);

export async function testFirestoreConnection(): Promise<'connected' | 'offline'> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return 'connected';
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration. Firestore client is offline.');
      return 'offline';
    }
    // Non-offline errors (e.g. missing test doc) still mean server is reachable
    return 'connected';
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
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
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
      providerInfo: []
    },
    operationType,
    path
  };

  console.warn(`Firestore notice (operation: ${operationType}, path: ${path}): ${errInfo.error}.`);
}
