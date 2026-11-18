import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// jsdom gaps that Radix (dropdown menu, radio group) relies on.
class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= NoopResizeObserver as unknown as typeof ResizeObserver;
const elementShims: Record<string, () => unknown> = {
  hasPointerCapture: () => false,
  releasePointerCapture: () => undefined,
  scrollIntoView: () => undefined,
};
// Node-environment test files (e.g. proxy-auth) have no DOM.
if (typeof Element !== 'undefined') {
  const elementProto = Element.prototype as unknown as Record<string, unknown>;
  for (const [name, shim] of Object.entries(elementShims)) elementProto[name] ??= shim;
}

// next/image validates remote hosts against next.config, which tests do not load. Render a plain img.
vi.mock('next/image', () => ({
  default: ({
    src,
    alt,
    fill: _fill,
    sizes: _sizes,
    priority: _priority,
    ...rest
  }: Record<string, unknown>) => createElement('img', { src, alt, ...rest }),
}));
