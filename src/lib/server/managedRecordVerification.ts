import { didDocumentUrl, fetchPublicJson } from './publicJson';
import { HttpError } from './http';
import type { ValidatedManagedRecordInput } from './validation';

export async function verifyManagedRecordOnPds(
  input: ValidatedManagedRecordInput,
  readJson = fetchPublicJson
) {
  let record: any;
  try {
    const doc = await readJson(didDocumentUrl(input.repoDid));
    if (doc?.id !== input.repoDid || !Array.isArray(doc.service)) throw new Error('Invalid DID document');
    const service = doc.service.find((entry: any) =>
      (entry.id === `${input.repoDid}#atproto_pds` || entry.id === '#atproto_pds') && entry.type === 'AtprotoPersonalDataServer');
    if (typeof service?.serviceEndpoint !== 'string') throw new Error('Missing PDS');
    const endpoint = new URL(service.serviceEndpoint);
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.port ||
        endpoint.search || endpoint.hash || endpoint.pathname !== '/') throw new Error('Invalid PDS');
    const url = new URL('/xrpc/com.atproto.repo.getRecord', endpoint);
    url.search = new URLSearchParams({ repo: input.repoDid, collection: input.collection, rkey: input.rkey }).toString();
    // fetchPublicJson pins public DNS addresses, rejects redirects and bounds time/size.
    record = await readJson(url);
  } catch {
    throw new HttpError(502, 'Could not verify the saved record with the account’s current PDS. Please retry.');
  }
  if (record?.uri !== input.uri || typeof record.cid !== 'string' || !record.cid ||
      !record.value || typeof record.value !== 'object' || Array.isArray(record.value) ||
      record.value.$type !== input.collection) {
    throw new HttpError(502, 'The PDS returned an invalid record');
  }
  if (input.cid && record.cid !== input.cid) {
    throw new HttpError(409, 'This record changed in another request. Refresh before retrying.');
  }
  return { recordValue: record.value as Record<string, unknown>, cid: record.cid };
}
