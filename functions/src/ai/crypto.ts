import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export interface EncryptedApiKey {
  v: 1;
  iv: string;
  tag: string;
  ciphertext: string;
  last4: string;
}

function encryptionKey(): Buffer {
  const secret = process.env.AI_KEY_ENCRYPTION_KEY;
  if (!secret || secret.length < 16) {
    throw new Error('AI_KEY_ENCRYPTION_KEY_MISSING');
  }
  return createHash('sha256').update(secret, 'utf8').digest();
}

/** AES-256-GCM 으로 API 키를 암호화한다. uid 를 AAD 로 묶어 다른 문서로 옮겨도 복호화되지 않는다. */
export function encryptApiKey(uid: string, apiKey: string): EncryptedApiKey {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(Buffer.from(uid, 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(apiKey, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: ciphertext.toString('base64'),
    last4: apiKey.slice(-4),
  };
}

export function decryptApiKey(uid: string, payload: EncryptedApiKey): string {
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(payload.iv, 'base64'));
  decipher.setAAD(Buffer.from(uid, 'utf8'));
  decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
