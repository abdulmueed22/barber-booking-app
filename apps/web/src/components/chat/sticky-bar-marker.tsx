'use client';

import { useStickyBarMarker } from './chat-widget';

/** Rendered next to a fixed bottom bar so the chat launcher sits above it on phones (task 10.6). */
export function StickyBarMarker() {
  useStickyBarMarker();
  return null;
}
