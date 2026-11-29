import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const SCANNED = ['src', 'tests', 'scripts', 'demo'];
const CODE = /\.(?:[cm]?[jt]sx?)$/;

/** Any import, re-export, dynamic import or require of `firebase/ai` or `@firebase/ai` (or a subpath). */
const IMPORTS_FIREBASE_AI = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"`](?:firebase|@firebase)\/ai(?:\/[^'"`]*)?['"`]/;

function codeFiles(dir: string): string[] {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : codeFiles(path);
    return CODE.test(entry.name) ? [path] : [];
  });
}

describe('firebase/ai stays inside the AI adapter (constitution 4)', () => {
  it('the pattern catches every way of importing it', () => {
    for (const line of [
      "import { getAI } from 'firebase/ai';",
      'import * as ai from "firebase/ai"',
      "export { getAI } from 'firebase/ai';",
      "import 'firebase/ai';",
      "const ai = await import('firebase/ai');",
      "const ai = require('@firebase/ai');",
      "import type { AI } from 'firebase/ai/dist';",
    ]) {
      expect(IMPORTS_FIREBASE_AI.test(line), line).toBe(true);
    }
    expect(IMPORTS_FIREBASE_AI.test("import { x } from 'firebase/app';")).toBe(false);
    expect(IMPORTS_FIREBASE_AI.test("import { x } from 'firebase/aix';")).toBe(false);
  });

  it('no file outside src/ai/ imports it', () => {
    const offenders = SCANNED.flatMap((dir) => codeFiles(join(ROOT, dir)))
      .map((file) => relative(ROOT, file).split(sep).join('/'))
      .filter((file) => !file.startsWith('src/ai/') && file !== 'tests/ai/importBoundary.test.ts')
      .filter((file) => IMPORTS_FIREBASE_AI.test(readFileSync(join(ROOT, file), 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('the adapter itself uses it', () => {
    expect(IMPORTS_FIREBASE_AI.test(readFileSync(join(ROOT, 'src/ai/firebaseLegs.ts'), 'utf8'))).toBe(true);
  });
});
