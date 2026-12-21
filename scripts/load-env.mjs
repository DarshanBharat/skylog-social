import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function stripInlineComment(value) {
  let inSingle = false;
  let inDouble = false;

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === "'" && !inDouble) inSingle = !inSingle;
    if (char === '"' && !inSingle) inDouble = !inDouble;
    if (char === '#' && !inSingle && !inDouble) {
      return value.slice(0, index).trim();
    }
  }

  return value.trim();
}

function normalizeValue(rawValue) {
  const value = stripInlineComment(rawValue);
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

export function loadLocalEnv() {
  for (const fileName of ['.env', '.env.local']) {
    const envPath = resolve(fileName);
    if (!existsSync(envPath)) continue;

    const lines = readFileSync(envPath, 'utf-8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      const separatorIndex = trimmed.indexOf('=');
      if (separatorIndex <= 0) continue;

      const key = trimmed.slice(0, separatorIndex).trim();
      const rawValue = trimmed.slice(separatorIndex + 1);
      if (!key || process.env[key] !== undefined) continue;

      process.env[key] = normalizeValue(rawValue);
    }
  }
}
