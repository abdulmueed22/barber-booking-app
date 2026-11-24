import type { Logger } from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../config/env';
import {
  EmailDeliveryError,
  MemoryEmailSender,
  createConsoleSender,
  createEmailSender,
  createResendSender,
} from './email';

const message = {
  to: 'ali@example.com',
  subject: 'Reset your password',
  html: '<p>Open http://localhost:3000/reset-password?token=abc</p>',
  text: 'Open http://localhost:3000/reset-password?token=abc',
};

function fakeLogger() {
  const info = vi.fn();
  return { log: { info } as unknown as Logger, info };
}

const baseEnv = {
  DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/barber',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'r'.repeat(32),
};

describe('email senders', () => {
  it('console provider logs to and subject', async () => {
    const { log, info } = fakeLogger();
    await createConsoleSender(log, 'development').send(message);

    expect(info).toHaveBeenCalledOnce();
    const [fields] = info.mock.calls[0] as [Record<string, string>];
    expect(fields).toMatchObject({ event: 'email', to: message.to, subject: message.subject });
    // Outside production the text is logged so developers can open the link.
    expect(fields.text).toContain('token=abc');
  });

  it('console provider hides the body in production', async () => {
    const { log, info } = fakeLogger();
    await createConsoleSender(log, 'production').send(message);

    expect(info).toHaveBeenCalledOnce();
    expect(JSON.stringify(info.mock.calls)).not.toContain('token=abc');
  });

  it('resend provider posts the expected body', async () => {
    const fetchStub = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response('{"id":"1"}', { status: 200 })),
    );
    await createResendSender('re_secret', 'Barber <no-reply@example.com>', fetchStub).send(message);

    expect(fetchStub).toHaveBeenCalledOnce();
    const [url, init] = fetchStub.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer re_secret');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init?.body as string)).toEqual({
      from: 'Barber <no-reply@example.com>',
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text,
    });
  });

  it('resend non-2xx throws EmailDeliveryError without the key', async () => {
    const fetchStub = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response('{"message":"bad key"}', { status: 403 })),
    );
    const sender = createResendSender('re_secret', 'from@example.com', fetchStub);

    const error = await sender.send(message).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(EmailDeliveryError);
    expect((error as EmailDeliveryError).status).toBe(403);
    expect(String((error as Error).message)).not.toContain('re_secret');
  });

  it('createEmailSender picks the provider from env', async () => {
    const { log, info } = fakeLogger();
    const consoleSender = createEmailSender(parseEnv(baseEnv), log);
    await consoleSender.send(message);
    expect(info).toHaveBeenCalledOnce();

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 200 }));
    try {
      const resend = createEmailSender(
        parseEnv({ ...baseEnv, EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_x' }),
        log,
      );
      await resend.send(message);
      expect(fetchSpy).toHaveBeenCalledOnce();
      expect(info).toHaveBeenCalledOnce(); // not logged again by the console provider
    } finally {
      fetchSpy.mockRestore();
    }

    const smtp = createEmailSender(
      parseEnv({
        ...baseEnv,
        EMAIL_PROVIDER: 'smtp',
        SMTP_HOST: 'smtp.example.com',
        SMTP_PORT: '587',
        SMTP_USER: 'u',
        SMTP_PASS: 'p',
      }),
      log,
    );
    expect(typeof smtp.send).toBe('function');
  });

  it('memory sender collects and clears', async () => {
    const sender = new MemoryEmailSender();
    await sender.send(message);
    expect(sender.sent).toEqual([message]);
    sender.clear();
    expect(sender.sent).toEqual([]);
  });
});
