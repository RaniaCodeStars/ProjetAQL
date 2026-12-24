// Vitest fails to find its suites when the working directory has a lowercase
// drive letter (c:\), as VS Code terminals often do on Windows.
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const cwd = root.replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const cli = path.join(cwd, 'node_modules', 'vitest', 'vitest.mjs');
const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
process.exit(result.status ?? 1);
