// Starts the Vite dev server, then Electron pointing at it.
import { spawn } from 'node:child_process';
import path from 'node:path';
import electron from 'electron';
import { build, createServer } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
await build({ root, configFile: path.join(root, 'vite.main.config.ts') });
const server = await createServer({ root, configFile: path.join(root, 'vite.config.ts') });
await server.listen();

const child = spawn(String(electron), [root], {
  stdio: 'inherit',
  env: { ...process.env, CUISEUR_DEV_URL: server.resolvedUrls?.local[0] },
});
child.on('exit', async (code) => {
  await server.close();
  process.exit(code ?? 0);
});
