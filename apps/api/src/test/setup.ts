import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';

// Runs before each test file imports src/config/env.ts.
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
loadDotenv({ path: path.join(repoRoot, '.env'), quiet: true });

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
// Unit tests never connect; a syntactically valid URL keeps env validation happy without a .env.
process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:5432/barber';
