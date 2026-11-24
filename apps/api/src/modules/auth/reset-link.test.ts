import { describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../lib/email';
import { createDeliverResetLink } from './reset-link';

const link = {
  to: 'ali@example.com',
  name: 'Ali',
  url: 'http://localhost:3000/reset-password?token=abc',
};

describe('deliverResetLink', () => {
  it('emails the reset link through the sender', async () => {
    const sender = new MemoryEmailSender();
    await createDeliverResetLink(sender)(link);

    expect(sender.sent).toHaveLength(1);
    const [email] = sender.sent;
    expect(email?.to).toBe(link.to);
    expect(email?.subject).toMatch(/reset/i);
    expect(email?.text).toContain(link.url);
    expect(email?.html).toContain('reset-password?token=abc');
  });
});
