'use client';

import { CHAT_DOWN_MESSAGE } from '@barber/shared';
import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * Isolates the chat widget (task 10.6): a render or stream error inside it shows "the chatbot is down" in its own
 * corner and never breaks the page around it.
 */
export class ChatErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('chat_widget_failed', error.name, info.componentStack?.split('\n')[1]?.trim());
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <p
        role="status"
        className="fixed right-4 bottom-4 z-40 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-md"
      >
        {CHAT_DOWN_MESSAGE}
      </p>
    );
  }
}
