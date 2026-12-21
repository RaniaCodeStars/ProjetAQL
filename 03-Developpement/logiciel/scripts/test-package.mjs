// Runs the end-to-end tests against the packaged app built by `npm run dist`.
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const cwd = path.resolve(import.meta.dirname, '..');
const cli = path.join(cwd, 'node_modules', '@playwright', 'test', 'cli.js');
const env = { ...process.env, CUISEUR_EXE: path.join(cwd, 'release', 'win-unpacked', 'Cuiseur de riz.exe') };
const result = spawnSync(process.execPath, [cli, 'test', ...process.argv.slice(2)], { cwd, env, stdio: 'inherit' });
process.exit(result.status ?? 1);
