import { FieldValue } from 'firebase-admin/firestore';
import { db, toIso } from '../shared/firebase';
import { decryptApiKey, encryptApiKey, type EncryptedApiKey } from './crypto';

const COLLECTION = 'aiKeys';

export interface ApiKeyMeta {
  configured: true;
  last4: string;
  updatedAt: string | null;
}

export async function saveUserApiKey(uid: string, apiKey: string): Promise<EncryptedApiKey> {
  const encrypted = encryptApiKey(uid, apiKey);
  await db.doc(`${COLLECTION}/${uid}`).set(
    {
      ...encrypted,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  return encrypted;
}

export async function loadUserApiKey(uid: string): Promise<string | null> {
  const snap = await db.doc(`${COLLECTION}/${uid}`).get();
  if (!snap.exists) return null;
  const data = snap.data() as Partial<EncryptedApiKey> | undefined;
  if (!data?.iv || !data.tag || !data.ciphertext) return null;
  try {
    return decryptApiKey(uid, {
      v: 1,
      iv: data.iv,
      tag: data.tag,
      ciphertext: data.ciphertext,
      last4: String(data.last4 ?? ''),
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'AI_KEY_ENCRYPTION_KEY_MISSING') throw error;
    console.log(
      JSON.stringify({
        severity: 'WARNING',
        fn: 'aiKeyStore',
        code: 'AI_KEY_DECRYPT_FAILED',
        message: error instanceof Error ? error.message : 'unknown',
      }),
    );
    return null;
  }
}

export async function loadUserApiKeyMeta(uid: string): Promise<ApiKeyMeta | null> {
  const snap = await db.doc(`${COLLECTION}/${uid}`).get();
  if (!snap.exists) return null;
  const data = snap.data() ?? {};
  if (typeof data.ciphertext !== 'string' || typeof data.last4 !== 'string') return null;
  return {
    configured: true,
    last4: data.last4,
    updatedAt: toIso(data.updatedAt),
  };
}

export async function deleteUserApiKey(uid: string): Promise<void> {
  await db.doc(`${COLLECTION}/${uid}`).delete();
}
