import crypto from 'node:crypto';
import { env } from '$env/dynamic/private';

let derivedKey: Buffer | null = null;

function getKey(): Buffer {
  if (!derivedKey) {
    const secret = env.SESSION_SECRET;
    if (!secret && process.env.NODE_ENV === 'production') {
      throw new Error('FATAL: SESSION_SECRET private environment variable is required and must not be empty.');
    }
    derivedKey = crypto.createHash('sha256').update(secret || 'dummy_session_secret_for_build').digest();
  }
  return derivedKey;
}

export function encrypt(text: string): string {
  const iv = crypto.randomBytes(12); // Standard 12-byte IV for GCM
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

export function decrypt(encryptedText: string): string {
  const parts = encryptedText.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted text format');
  }
  const iv = Buffer.from(parts[0], 'hex');
  const authTag = Buffer.from(parts[1], 'hex');
  const encrypted = parts[2];
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export function encryptJson(value: unknown): string {
  return encrypt(JSON.stringify(value));
}

export function decryptJson<T>(encryptedText: string): T {
  return JSON.parse(decrypt(encryptedText)) as T;
}
