import { createHash, randomInt } from 'node:crypto';
import { db } from '../shared/firebase';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
const TTL_DAYS = 180;

export function normalizeRejoinCode(value: string): string {
  return value.trim().toUpperCase().replace(/[\s-]/g, '');
}

export function hashRejoinCode(value: string): string {
  return createHash('sha256').update(normalizeRejoinCode(value)).digest('hex');
}

function makeCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    code += ALPHABET[randomInt(0, ALPHABET.length)];
  }
  return code;
}

/** 학생 계정에 새 이어하기 코드를 발급하고, 이전 코드 해시는 폐기한다. */
export async function issueRejoinCode(uid: string, classroomId: string): Promise<string> {
  const userRef = db.doc(`users/${uid}`);
  const userSnap = await userRef.get();
  const previousHash = typeof userSnap.data()?.rejoinCodeHash === 'string'
    ? String(userSnap.data()?.rejoinCodeHash)
    : '';

  let code = '';
  let hash = '';
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = makeCode();
    const candidateHash = hashRejoinCode(candidate);
    const existing = await db.doc(`rejoinCodeHashes/${candidateHash}`).get();
    if (!existing.exists) {
      code = candidate;
      hash = candidateHash;
      break;
    }
  }
  if (!code) throw new Error('REJOIN_CODE_COLLISION');

  await db.doc(`rejoinCodeHashes/${hash}`).set({
    uid,
    classroomId,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + TTL_DAYS * 24 * 60 * 60 * 1000),
  });
  await userRef.set({ rejoinCodeHash: hash, updatedAt: new Date() }, { merge: true });
  if (previousHash && previousHash !== hash) {
    await db.doc(`rejoinCodeHashes/${previousHash}`).delete().catch(() => undefined);
  }
  return code;
}
