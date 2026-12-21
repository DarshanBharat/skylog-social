const MIN_SESSION_SECRET_LENGTH = 32;
const DID_PATTERN = /^did:[a-z0-9]+:[a-zA-Z0-9._:%-]+$/;
const PLACEHOLDER_VALUES = new Set([
  '',
  'replace-with-at-least-32-random-characters',
  'changeme',
  'change-me',
  'password',
  'secret',
  'example',
  'exampleadmin',
  'your_secure_password'
]);

let validated = false;

function value(name: string) {
  return String(process.env[name] || '').trim();
}

function isPlaceholder(input: string) {
  const normalized = input.trim().toLowerCase();
  return (
    PLACEHOLDER_VALUES.has(normalized) ||
    normalized.includes('example') ||
    normalized.includes('replace') ||
    normalized.includes('localhost')
  );
}

function requireValue(name: string, errors: string[]) {
  const current = value(name);
  if (!current || isPlaceholder(current)) {
    errors.push(`${name} must be set to a real production value`);
  }
  return current;
}

export function getConfiguredAdminDids() {
  return (value('PRIMARY_ADMIN_DIDS') || value('PRIMARY_ADMIN_DID'))
    .split(',')
    .map((did) => did.trim())
    .filter(Boolean);
}

export function validateProductionConfig() {
  const errors: string[] = [];
  const sessionSecret = requireValue('SESSION_SECRET', errors);
  if (sessionSecret && sessionSecret.length < MIN_SESSION_SECRET_LENGTH) {
    errors.push(`SESSION_SECRET must be at least ${MIN_SESSION_SECRET_LENGTH} characters`);
  }

  const databaseUrl = requireValue('DATABASE_URL', errors);
  if (databaseUrl && databaseUrl.includes('postgres:postgres@')) {
    errors.push('DATABASE_URL must not use default postgres credentials in production');
  }

  requireValue('IGDB_CLIENT_ID', errors);
  requireValue('IGDB_CLIENT_SECRET', errors);
  requireValue('STEAM_API_KEY', errors);

  const adminDids = getConfiguredAdminDids();
  if (adminDids.length === 0) {
    errors.push('PRIMARY_ADMIN_DIDS must contain at least one immutable admin DID');
  }
  for (const did of adminDids) {
    if (!DID_PATTERN.test(did) || isPlaceholder(did)) {
      errors.push(`PRIMARY_ADMIN_DIDS contains an invalid DID: ${did}`);
    }
  }

  return {
    ok: errors.length === 0,
    errors
  };
}

export function assertProductionConfig() {
  if (validated) return;
  const result = validateProductionConfig();
  if (!result.ok) {
    throw new Error(`Production configuration is unsafe:\n- ${result.errors.join('\n- ')}`);
  }
  validated = true;
}
