export function isAtprotoRecordOwner(userDid: string, uri: string) {
  const match = /^at:\/\/(did:[^/?#]+)\/([a-zA-Z0-9.-]+)\/([a-zA-Z0-9._~:-]+)$/.exec(uri);
  return Boolean(userDid && match && match[1] === userDid && !['.', '..'].includes(match[3]));
}
