import { defineConfig } from 'drizzle-kit';
import { loadDotenvFile } from './src/config/dotenv';

loadDotenvFile();

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is not set. Add it to the root .env (see .env.example).');
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './src/db/migrations',
  casing: 'snake_case',
  strict: true,
  verbose: true,
  dbCredentials: { url },
});
