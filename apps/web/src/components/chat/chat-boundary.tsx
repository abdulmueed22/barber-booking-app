'use client';

import { Component, type ReactNode } from 'react';

/** A crash inside the chat widget must never take the page down with it (task 11.1): render nothing instead. */
export class ChatBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    console.error('chat_widget_crashed', error);
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}
