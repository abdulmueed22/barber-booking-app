// Starts Next.js with the repo-root .env already in the process environment.
// Next's dev server reloads env files from apps/web and resets process.env, which drops values
// that next.config.mjs loaded from the root. Values present before Next starts survive that reset,
// the same way real env vars do on Vercel. Real env vars always win over .env.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nextEnv from '@next/env';

const here = path.dirname(fileURLToPath(import.meta.url));
nextEnv.loadEnvConfig(path.resolve(here, '../../..'), process.argv[2] === 'dev');

const nextBin = createRequire(import.meta.url).resolve('next/dist/bin/next');
const child = spawn(process.execPath, [nextBin, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: process.env,
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}
child.on('exit', (code, signal) => {
  process.exit(code ?? (signal ? 1 : 0));
});
