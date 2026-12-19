import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (file: string): string => readFileSync(path.join(ROOT, file), 'utf8');

const tableIds = (text: string): string[] => [...text.matchAll(/^\| (REQ-\d+) \|/gm)].map((m) => m[1] ?? '');

const matrix = read('../documents/traceability.md')
  .split('\n')
  .filter((line) => /^\| REQ-\d+ \|/.test(line))
  .map((line) => {
    const [, id = '', modules = '', tests = ''] = line.split('|').map((cell) => cell.trim());
    return { id, modules: modules.split(', '), tests: tests.split(', ') };
  });

const planned = (entry: string): boolean => entry.startsWith('Planned');

describe('[REQ-20] [REQ-23] traceability matrix', () => {
  it('lists every requirement exactly once', () => {
    const required = tableIds(read('../documents/requirements.md'));
    expect(required.length).toBeGreaterThan(0);
    expect(matrix.map((row) => row.id)).toEqual(required);
  });

  for (const { id, modules, tests } of matrix) {
    it(`${id} points to existing files and tagged tests`, () => {
      for (const file of [...modules, ...tests].filter((entry) => !planned(entry))) {
        expect(existsSync(path.join(ROOT, file)), file).toBe(true);
      }
      for (const file of tests.filter((entry) => !planned(entry))) {
        expect(read(file), `${file} has no [${id}] tag`).toContain(`[${id}]`);
      }
    });
  }
});

describe('[REQ-42] code quality settings', () => {
  it('uses TypeScript strict mode and forbids any', () => {
    expect(read('tsconfig.json')).toContain('"strict": true');
    expect(read('eslint.config.js')).toContain("'@typescript-eslint/no-explicit-any': 'error'");
  });
});
