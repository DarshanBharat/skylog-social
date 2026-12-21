import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';

/** Only global unicast addresses are eligible for user-controlled HTTPS lookups. */
export function isPublicAddress(address: string) {
  if (isIP(address) === 4) {
    const [a, b, c] = address.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113));
  }
  if (isIP(address) === 6) {
    // Exclude mapped IPv4, local/link-local, multicast, transition and special-use ranges.
    const [first, second = '0'] = address.toLowerCase().split(':');
    const prefix = parseInt(first, 16);
    return prefix >= 0x2000 && prefix <= 0x3fff && prefix !== 0x2002 &&
      !(prefix === 0x2001 && (parseInt(second, 16) < 0x200 || parseInt(second, 16) === 0xdb8)) &&
      !(prefix === 0x3fff && parseInt(second, 16) < 0x1000);
  }
  return false;
}

/** Pin DNS resolution to the validated address; never follow redirects or send cookies. */
export async function fetchPublicJson(url: URL, headers: Record<string, string> = {}): Promise<any> {
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) {
    throw new Error('Invalid public HTTPS URL');
  }
  const signal = AbortSignal.timeout(8000);
  const addresses = await Promise.race([
    lookup(url.hostname, { all: true }),
    new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
  ]);
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error('Private or reserved addresses are not allowed');
  }
  const pinned = addresses[0];
  return new Promise((resolve, reject) => {
    const req = request(url, {
      signal,
      agent: false,
      headers: { Accept: 'application/json', ...headers },
      lookup: (_host, options, callback) => {
        if (options.all) callback(null, [pinned]);
        else callback(null, pinned.address, pinned.family);
      }
    }, (res) => {
      if (res.statusCode !== 200) {
        res.destroy();
        reject(new Error(`Identity service returned ${res.statusCode}`));
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > 256 * 1024) {
          req.destroy(new Error('Identity response is too large'));
        } else chunks.push(chunk);
      });
      res.on('error', reject);
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
        catch { reject(new Error('Invalid identity response')); }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

export function didDocumentUrl(did: string) {
  if (/^did:plc:[a-z2-7]{24}$/.test(did)) return new URL(`https://plc.directory/${did}`);
  // AT Protocol did:web identifiers use a hostname, without paths, ports or fragments.
  if (/^did:web:(?=.{1,253}$)[a-z0-9]+(?:[a-z0-9.-]*[a-z0-9])?$/i.test(did)) {
    const host = did.slice(8);
    if (!host.includes('.') || host.split('.').some(label => !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label))) {
      throw new Error('Invalid DID hostname');
    }
    return new URL(`https://${host}/.well-known/did.json`);
  }
  throw new Error('Unsupported or invalid DID');
}
