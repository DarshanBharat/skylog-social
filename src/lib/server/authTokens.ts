import { createHash } from 'node:crypto';
import { verifySignature } from '@atproto/crypto';
import { didDocumentUrl, fetchPublicJson } from './publicJson';
import { SKYLOG_SERVICE_AUTH_METHOD } from '../atproto/serviceAuth';

export type ResolveAuthenticatedDidOptions = { serviceAudiences?: string[] };
type AuthResult = { did: string | null; error?: string; details?: Record<string, unknown> };

function decodePart(token: string, index: number): Record<string, any> {
  const value = JSON.parse(Buffer.from(token.split('.')[index], 'base64url').toString('utf8'));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid token');
  return value;
}

export function createAuthVerifier(readJson = fetchPublicJson) {
  const cache = new Map<string, { did: string; expiresAt: number }>();
  return async (authHeader: string | null, options: ResolveAuthenticatedDidOptions = {}): Promise<AuthResult> => {
    const match = authHeader?.match(/^Bearer\s+(\S+)$/i);
    if (!match || match[1].length > 8192) return { did: null, error: 'A valid bearer token is required' };
    const token = match[1];
    try {
      const isJwt = token.split('.').length === 3;
      const payload = isJwt ? decodePart(token, 1) : null;
      const now = Date.now();
      if (payload && (!Number.isFinite(payload.exp) || payload.exp * 1000 <= now)) {
        return { did: null, error: 'Token has expired or is missing an expiry' };
      }
      const audiences = [...(options.serviceAudiences || [])].sort();
      const key = createHash('sha256').update(JSON.stringify([token, audiences])).digest('hex');
      const cached = cache.get(key);
      if (cached && cached.expiresAt > now) return { did: cached.did };
      let did: string;
      if (payload && typeof payload.iss === 'string' && payload.iss.startsWith('did:') &&
          (payload.sub === undefined || payload.sub === payload.iss)) {
        if (!audiences.length || typeof payload.aud !== 'string' || !audiences.includes(payload.aud)) {
          return { did: null, error: 'Service auth audience does not match this endpoint' };
        }
        if (!Number.isFinite(payload.iat) || payload.iat * 1000 > now + 60_000 ||
            payload.exp <= payload.iat || payload.exp - payload.iat > 300 ||
            (payload.lxm !== undefined && payload.lxm !== SKYLOG_SERVICE_AUTH_METHOD)) {
          return { did: null, error: 'Invalid service auth lifetime or method scope' };
        }
        const header = decodePart(token, 0);
        if (header.typ !== 'JWT' || !['ES256', 'ES256K'].includes(header.alg) ||
            (header.kid !== undefined && header.kid !== '#atproto')) {
          return { did: null, error: 'Unsupported service auth signing key' };
        }
        const doc = await readJson(didDocumentUrl(payload.iss));
        if (doc?.id !== payload.iss || !Array.isArray(doc.verificationMethod)) throw new Error('DID mismatch');
        const method = doc.verificationMethod.find((entry: any) =>
          entry.id === `${payload.iss}#atproto` && entry.controller === payload.iss &&
          typeof entry.publicKeyMultibase === 'string');
        if (!method) throw new Error('Missing account signing key');
        const parts = token.split('.');
        if (!await verifySignature(`did:key:${method.publicKeyMultibase}`,
          new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
          Buffer.from(parts[2], 'base64url'), { jwtAlg: header.alg })) throw new Error('Invalid signature');
        did = payload.iss;
      } else {
        // Browser OAuth uses a DID-signed service token for this app. Legacy sessions are
        // validated only by our fixed PDS, never by an issuer supplied in an untrusted JWT.
        if (payload && typeof payload.iss === 'string' && payload.iss.startsWith('https:')) {
          return { did: null, error: 'Use a service auth token for OAuth authentication' };
        }
        const session = await readJson(new URL('https://bsky.social/xrpc/com.atproto.server.getSession'), {
          Authorization: `Bearer ${token}`
        });
        if (typeof session?.did !== 'string' || !session.did.startsWith('did:') ||
            (payload?.sub !== undefined && payload.sub !== session.did)) throw new Error('Session DID mismatch');
        did = session.did;
      }
      for (const [oldKey, entry] of cache) if (entry.expiresAt <= now) cache.delete(oldKey);
      if (cache.size >= 512) cache.delete(cache.keys().next().value!);
      cache.set(key, { did, expiresAt: payload ? Math.min(payload.exp * 1000, now + 60_000) : now + 60_000 });
      return { did };
    } catch {
      return { did: null, error: 'Token verification failed' };
    }
  };
}

export const resolveAuthenticatedDidWithDetails = createAuthVerifier();
export async function resolveAuthenticatedDid(authHeader: string | null, options: ResolveAuthenticatedDidOptions = {}) {
  return (await resolveAuthenticatedDidWithDetails(authHeader, options)).did;
}
