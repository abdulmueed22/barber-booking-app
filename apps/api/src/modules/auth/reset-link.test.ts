import type { Logger } from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { createDeliverResetLink } from './reset-link';

function fakeLogger() {
  const info = vi.fn();
  const warn = vi.fn();
  return { log: { info, warn } as unknown as Logger, info, warn };
}

const link = { to: 'ali@example.com', url: 'http://localhost:3000/reset-password?token=abc' };

describe('deliverResetLink', () => {
  it('deliverResetLink logs the url outside production', async () => {
    const { log, info, warn } = fakeLogger();
    await createDeliverResetLink(log, 'development')(link);

    expect(info).toHaveBeenCalledWith(
      { event: 'password_reset_link', to: link.to, url: link.url },
      'Password reset link',
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it('never logs the url in production', async () => {
    const { log, info, warn } = fakeLogger();
    await createDeliverResetLink(log, 'production')(link);

    expect(info).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledOnce();
    expect(JSON.stringify(warn.mock.calls)).not.toContain('token=abc');
  });
});
