import { getFirebaseCliToken } from './firebase-token.mjs';

const FIRESTORE_BASE = 'https://firestore.googleapis.com/v1';

function toFirestoreValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (typeof value === 'string') return { stringValue: value };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } };
  if (typeof value === 'object') {
    const fields = {};
    for (const [key, item] of Object.entries(value)) {
      if (item !== undefined) fields[key] = toFirestoreValue(item);
    }
    return { mapValue: { fields } };
  }
  throw new Error(`Firestore 값으로 바꿀 수 없습니다: ${String(value)}`);
}

function toFirestoreDocument(data) {
  return { fields: toFirestoreValue(data).mapValue.fields };
}

function fromFirestoreValue(value) {
  if (!value || typeof value !== 'object') return null;
  if ('nullValue' in value) return null;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('stringValue' in value) return value.stringValue;
  if ('timestampValue' in value) return value.timestampValue;
  if ('arrayValue' in value) return (value.arrayValue.values ?? []).map(fromFirestoreValue);
  if ('mapValue' in value) {
    const result = {};
    for (const [key, item] of Object.entries(value.mapValue.fields ?? {})) {
      result[key] = fromFirestoreValue(item);
    }
    return result;
  }
  return null;
}

export function fromFirestoreDocument(document) {
  if (!document?.fields) return null;
  const result = {};
  for (const [key, value] of Object.entries(document.fields)) {
    result[key] = fromFirestoreValue(value);
  }
  return result;
}

function documentUrl(projectId, path) {
  return `${FIRESTORE_BASE}/projects/${projectId}/databases/(default)/documents/${path}`;
}

export async function getFirestoreDoc(projectId, path) {
  const res = await fetch(documentUrl(projectId, path), {
    headers: { Authorization: `Bearer ${getFirebaseCliToken()}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Firestore GET ${path} 실패: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return fromFirestoreDocument(await res.json());
}

export async function setFirestoreDoc(projectId, path, data, options = {}) {
  const keys = Object.keys(data).filter((key) => data[key] !== undefined);
  const query = options.merge
    ? `?${keys.map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`).join('&')}`
    : '';
  const res = await fetch(`${documentUrl(projectId, path)}${query}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${getFirebaseCliToken()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(toFirestoreDocument(data)),
  });
  if (!res.ok) throw new Error(`Firestore PATCH ${path} 실패: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return fromFirestoreDocument(await res.json());
}

export async function listFirestoreDocs(projectId, path) {
  const res = await fetch(`${documentUrl(projectId, path)}?pageSize=300`, {
    headers: { Authorization: `Bearer ${getFirebaseCliToken()}` },
  });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Firestore LIST ${path} 실패: ${res.status} ${(await res.text()).slice(0, 300)}`);
  const body = await res.json();
  return (body.documents ?? []).map((doc) => ({
    id: doc.name.split('/').pop(),
    data: fromFirestoreDocument(doc),
  }));
}

export async function deleteFirestoreDoc(projectId, path) {
  const res = await fetch(documentUrl(projectId, path), {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${getFirebaseCliToken()}` },
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Firestore DELETE ${path} 실패: ${res.status} ${(await res.text()).slice(0, 300)}`);
  }
}
