import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const zincPort = process.env.ZINC_PORT || '4310';
const webPort = process.env.PORT || '3000';
const dataDir = process.env.ZINC_DATA_DIR || path.join(rootDir, '.zinc-data');

fs.mkdirSync(dataDir, { recursive: true });

const sharedEnv: NodeJS.ProcessEnv = {
  ...process.env,
  ZINC_PORT: zincPort,
  ZINC_DATA_DIR: dataDir,
  ZINC_SERVE_STATIC: 'false',
};

const tsxBin = path.join(rootDir, 'node_modules', '.bin', process.platform === 'win32' ? 'tsx.cmd' : 'tsx');
const viteBin = path.join(rootDir, 'node_modules', '.bin', process.platform === 'win32' ? 'vite.cmd' : 'vite');

const serverChild = spawn(tsxBin, ['watch', 'apps/server/src/index.ts'], {
  cwd: rootDir,
  env: sharedEnv,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

const webChild = spawn(
  viteBin,
  ['--port', webPort, '--host', '0.0.0.0'],
  {
    cwd: rootDir,
    env: {
      ...sharedEnv,
      PORT: webPort,
    },
    stdio: 'inherit',
    shell: process.platform === 'win32',
  },
);

let shuttingDown = false;

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  serverChild.kill('SIGTERM');
  webChild.kill('SIGTERM');
  setTimeout(() => process.exit(exitCode), 300);
}

serverChild.on('exit', (code) => {
  if (!shuttingDown && code !== 0) {
    console.error(`[dev] Servidor Fastify encerrou com código ${code}`);
    shutdown(code ?? 1);
  }
});

webChild.on('exit', (code) => {
  if (!shuttingDown && code !== 0) {
    console.error(`[dev] Interface Vite encerrou com código ${code}`);
    shutdown(code ?? 1);
  }
});

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
