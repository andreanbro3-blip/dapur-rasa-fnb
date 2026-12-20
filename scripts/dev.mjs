import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const isWindows = process.platform === 'win32';
const nodeBin = process.execPath;
const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');

const server = spawn(nodeBin, ['server/index.mjs'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'development' },
});

const client = spawn(nodeBin, [viteBin], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env },
});

function shutdown() {
  if (!server.killed) server.kill(isWindows ? undefined : 'SIGTERM');
  if (!client.killed) client.kill(isWindows ? undefined : 'SIGTERM');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
server.on('exit', (code) => {
  if (code && code !== 0) {
    console.error(`[dev] Server exited with code ${code}`);
  }
});
client.on('exit', (code) => {
  if (code && code !== 0) {
    console.error(`[dev] Client exited with code ${code}`);
  }
});
