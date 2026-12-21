import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Lexicons } from '@atproto/lexicon';

const lexiconsDir = './lexicons';
const files = readdirSync(lexiconsDir).filter(f => f.endsWith('.json'));

console.log(`Found ${files.length} lexicon schemas to validate...\n`);

const lexicons = new Lexicons();
let hasErrors = false;

// First pass: parse and validate individual lexicon documents
const docs = [];
for (const file of files) {
  const filePath = join(lexiconsDir, file);
  try {
    const raw = readFileSync(filePath, 'utf8');
    const doc = JSON.parse(raw);
    docs.push({ file, doc });
  } catch (err) {
    console.error(`❌ JSON parse error in ${file}:`, err.message || err);
    hasErrors = true;
  }
}

// Second pass: add them to the Lexicons instance to validate schemas and cross-references
for (const { file, doc } of docs) {
  try {
    lexicons.add(doc);
    console.log(`✅ Validated structure of ${file}`);
  } catch (err) {
    console.error(`❌ Lexicon validation error in ${file}:`, err.message || err);
    hasErrors = true;
  }
}

if (hasErrors) {
  console.error('\n🔴 Lexicon validation failed.');
  process.exit(1);
} else {
  console.log('\n🟢 All lexicons are structurally sound and compatible!');
  process.exit(0);
}
