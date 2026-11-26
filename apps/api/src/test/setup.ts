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
// Test-only secrets (unit tests run without a .env) and a fast bcrypt cost.
process.env.JWT_ACCESS_SECRET ??= 'test-access-secret-at-least-32-characters-long';
process.env.JWT_REFRESH_SECRET ??= 'test-refresh-secret-at-least-32-characters-long';
process.env.BCRYPT_COST = '4';
// Tests never call real model providers (the .env may hold real keys).
process.env.LLM_PROVIDER = 'fake';
