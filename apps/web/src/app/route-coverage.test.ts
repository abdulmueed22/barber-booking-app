import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Task 11.1 "no blank screens": every page has a loading state and an error boundary, either in its own folder or
 * in an ancestor inside its top-level area ((public), (auth), (customer), barber, admin).
 */
const APP = path.dirname(fileURLToPath(import.meta.url));

/** Pages that never wait: redirects and fully static content. */
const NO_LOADING_NEEDED = new Set(['(customer)/account']);

function pageDirs(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) pageDirs(full, out);
    else if (name === 'page.tsx') out.push(path.relative(APP, dir).split(path.sep).join('/'));
  }
  return out;
}

function hasInAreaAncestor(rel: string, file: string): boolean {
  const parts = rel.split('/');
  for (let i = parts.length; i >= 1; i -= 1) {
    if (existsSync(path.join(APP, ...parts.slice(0, i), file))) return true;
  }
  return false;
}

const pages = pageDirs(APP).filter((rel) => rel !== '');

describe('route coverage', () => {
  it('finds the app pages', () => {
    expect(pages.length).toBeGreaterThan(30);
  });

  it.each(pages)('%s has a loading state', (rel) => {
    if (NO_LOADING_NEEDED.has(rel)) return;
    expect(hasInAreaAncestor(rel, 'loading.tsx')).toBe(true);
  });

  it.each(pages)('%s has an error boundary', (rel) => {
    expect(hasInAreaAncestor(rel, 'error.tsx')).toBe(true);
  });

  it('has a global error boundary and a 404 page', () => {
    expect(existsSync(path.join(APP, 'global-error.tsx'))).toBe(true);
    expect(existsSync(path.join(APP, 'not-found.tsx'))).toBe(true);
  });
});
