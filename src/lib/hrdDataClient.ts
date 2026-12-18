export interface HrdCollectionReference {
  kind: 'collection';
  collectionName: string;
}
export interface HrdDocumentReference {
  kind: 'document';
  collectionName: string;
  documentId: string;
}
export type HrdReference = HrdCollectionReference | HrdDocumentReference;

interface HrdDocument<T = Record<string, unknown>> {
  id: string;
  data: () => any;
  ref: HrdDocumentReference;
}
interface HrdQuerySnapshot<T = Record<string, unknown>> {
  docs: HrdDocument<T>[];
  empty: boolean;
  forEach: (callback: (document: HrdDocument<T>) => void) => void;
}
interface HrdDocumentSnapshot<T = Record<string, unknown>> {
  id: string;
  exists: () => boolean;
  data: () => any;
}

function documentSnapshot<T>(value: { id: string; data: T } | null): HrdDocumentSnapshot<T> {
  return {
    id: value?.id || '',
    exists: () => value !== null,
    data: () => (value?.data ?? {}) as T,
  };
}
function querySnapshot<T>(values: Array<{ id: string; data: T }>, collectionName: string): HrdQuerySnapshot<T> {
  const docs = values.map(value => ({ id: value.id, ref: { kind: 'document' as const, collectionName, documentId: value.id }, data: () => value.data }));
  return { docs, empty: docs.length === 0, forEach: callback => docs.forEach(callback) };
}
async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${body.error || 'Permintaan data gagal.'} (HTTP ${response.status})`);
  return body as T;
}

export function collection(_db: unknown, ...segments: string[]): HrdCollectionReference {
  return { kind: 'collection', collectionName: segments[segments.length - 1] };
}
export function doc(_db: unknown, ...segments: string[]): HrdDocumentReference {
  return { kind: 'document', collectionName: segments[segments.length - 2], documentId: segments[segments.length - 1] };
}
export async function getDocs(ref: HrdCollectionReference): Promise<HrdQuerySnapshot> {
  const result = await requestJson<{ documents: Array<{ id: string; data: Record<string, unknown> }> }>(`/api/data/${encodeURIComponent(ref.collectionName)}`);
  return querySnapshot(result.documents || [], ref.collectionName);
}
export async function setDoc(ref: HrdDocumentReference, data: Record<string, unknown>, options?: { merge?: boolean }): Promise<void> {
  await requestJson(`/api/data/${encodeURIComponent(ref.collectionName)}/${encodeURIComponent(ref.documentId)}`, {
    method: 'PUT',
    body: JSON.stringify({ data, merge: options?.merge === true }),
  });
}
export async function deleteDoc(ref: HrdDocumentReference): Promise<void> {
  await requestJson(`/api/data/${encodeURIComponent(ref.collectionName)}/${encodeURIComponent(ref.documentId)}`, { method: 'DELETE' });
}
const activeListeners = new Set<() => void>();

export function notifyAuthChanged(): void {
  activeListeners.forEach(refresh => refresh());
}

export function onSnapshot(ref: HrdCollectionReference, next: (snapshot: HrdQuerySnapshot) => void, error?: (reason: Error) => void): () => void;
export function onSnapshot(ref: HrdDocumentReference, next: (snapshot: HrdDocumentSnapshot) => void, error?: (reason: Error) => void): () => void;
export function onSnapshot(
  ref: HrdReference,
  next: (snapshot: any) => void,
  error?: (reason: Error) => void,
): () => void {
  let active = true;
  let busy = false;
  let pausedForAuth = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  const poll = async () => {
    if (!active || busy || pausedForAuth) return;
    busy = true;
    try {
      if (ref.kind === 'collection') {
        const snapshot = await getDocs(ref);
        if (active) next(snapshot);
      } else {
        const result = await requestJson<{ document: { id: string; data: Record<string, unknown> } | null }>(
          `/api/data/${encodeURIComponent(ref.collectionName)}/${encodeURIComponent(ref.documentId)}`,
        );
        if (active) next(documentSnapshot(result.document));
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason);
      if (message.includes('(HTTP 401)') || message.includes('(HTTP 403)')) {
        pausedForAuth = true;
      } else if (active) {
        error?.(reason instanceof Error ? reason : new Error(message));
      }
    } finally {
      busy = false;
    }
  };
  const refresh = () => {
    pausedForAuth = false;
    void poll();
  };
  activeListeners.add(refresh);
  void poll();
  timer = setInterval(() => { void poll(); }, 5000);
  return () => {
    active = false;
    activeListeners.delete(refresh);
    if (timer) clearInterval(timer);
  };
}
