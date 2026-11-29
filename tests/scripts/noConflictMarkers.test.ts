import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A merge that stopped half-way leaves conflict markers behind. This guards
 * every file of the project's own text (source, tests, docs, scripts, root
 * config), not only the files one merge happened to touch, so a leftover
 * marker anywhere fails the build instead of shipping.
 */

const root = process.cwd();
const scanned = ['src', 'tests', 'docs', 'scripts', 'spec'];
const skipDirs = new Set(['node_modules', '.git', 'dist', 'coverage']);
const textFile = /\.(ts|tsx|js|mjs|cjs|json|md|css|html|yml|yaml)$/;

// Built from repeats so this file never contains a marker itself.
const open = '<'.repeat(7);
const middle = '='.repeat(7);
const close = '>'.repeat(7);

/** The 1-based line numbers of the conflict-marker lines in `text`. */
function conflictMarkerLines(text: string): number[] {
  const lines = text.split(/\r?\n/);
  const hasOpenOrClose = lines.some((l) => l.startsWith(`${open} `) || l === open || l.startsWith(`${close} `) || l === close);
  const hits: number[] = [];
  lines.forEach((line, i) => {
    const isOpenOrClose = line === open || line === close || line.startsWith(`${open} `) || line.startsWith(`${close} `);
    // A bare ======= line can be a Markdown heading underline; it is a marker
    // only alongside an opening or closing one.
    const isMiddle = hasOpenOrClose && line.trimEnd() === middle;
    if (isOpenOrClose || isMiddle) hits.push(i + 1);
  });
  return hits;
}

function filesUnder(dir: string): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  return entries.flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return skipDirs.has(name) ? [] : filesUnder(path);
    return textFile.test(name) ? [path] : [];
  });
}

describe('conflictMarkerLines', () => {
  it('finds each kind of marker, with or without a branch name, in LF and CRLF text', () => {
    const block = [`${open} HEAD`, 'ours', middle, 'theirs', `${close} autobuild/c9`].join('\n');
    expect(conflictMarkerLines(block)).toEqual([1, 3, 5]);
    expect(conflictMarkerLines(block.replace(/\n/g, '\r\n'))).toEqual([1, 3, 5]);
    expect(conflictMarkerLines([open, 'a', middle, 'b', close].join('\n'))).toEqual([1, 3, 5]);
    expect(conflictMarkerLines(`x\n${close} other`)).toEqual([2]);
  });

  it('leaves a Markdown heading underline and ordinary arrows alone', () => {
    expect(conflictMarkerLines(`Title\n${middle}\n\ntext`)).toEqual([]);
    expect(conflictMarkerLines('a <<<<<<< b\nx >>>>>>> y\n// =======')).toEqual([]);
  });
});

describe('the project tree', () => {
  it('has no conflict markers left in any source, test, doc or script file', () => {
    const rootFiles = readdirSync(root)
      .filter((name) => textFile.test(name))
      .map((name) => join(root, name));
    const files = [...rootFiles, ...scanned.flatMap((d) => filesUnder(join(root, d)))];
    expect(files.length).toBeGreaterThan(0);
    const leftovers = files.flatMap((file) =>
      conflictMarkerLines(readFileSync(file, 'utf8')).map((line) => `${relative(root, file)}:${line}`),
    );
    expect(leftovers).toEqual([]);
  });
});
