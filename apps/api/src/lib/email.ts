import nodemailer, { type Transporter } from 'nodemailer';
import type { Logger } from 'pino';
import type { Env } from '../config/env';
import { logger as defaultLogger } from './logger';

/**
 * Email delivery (task 8.1, ARCHITECTURE §10). `EMAIL_PROVIDER` picks the provider, so switching from
 * `console` to `resend` or `smtp` needs no code change. Callers never await delivery on a request path.
 */

export type EmailMessage = { to: string; subject: string; html: string; text: string };
/** What a template returns; the caller adds `to`. */
export type RenderedEmail = { subject: string; html: string; text: string };

export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

/** A provider answered with an error. Carries the HTTP status only, never the key or the message body. */
export class EmailDeliveryError extends Error {
  override name = 'EmailDeliveryError';
  constructor(readonly status: number) {
    super(`Email provider answered ${status}`);
  }
}

const SEND_TIMEOUT_MS = 10_000;

/** Logs instead of sending. Outside production the text part is logged too, so dev can open reset and verify links. */
export function createConsoleSender(log: Logger, nodeEnv: Env['NODE_ENV']): EmailSender {
  return {
    send(message) {
      const fields: Record<string, string> = {
        event: 'email',
        to: message.to,
        subject: message.subject,
      };
      // In production the body can hold a live token, so it is never logged.
      if (nodeEnv !== 'production') fields.text = message.text;
      log.info(fields, 'Email (console provider)');
      return Promise.resolve();
    },
  };
}

/** Resend REST API through `fetch` (no SDK). */
export function createResendSender(
  apiKey: string,
  from: string,
  fetchImpl: typeof fetch = fetch,
): EmailSender {
  return {
    async send(message) {
      const response = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      if (!response.ok) throw new EmailDeliveryError(response.status);
    },
  };
}

type SmtpConfig = { host: string; port: number; user: string; pass: string };

/** One pooled transport per process, created on first use. */
let sharedTransport: Transporter | undefined;

export function createSmtpSender(config: SmtpConfig, from: string): EmailSender {
  return {
    async send(message) {
      sharedTransport ??= nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.port === 465,
        pool: true,
        auth: { user: config.user, pass: config.pass },
        connectionTimeout: SEND_TIMEOUT_MS,
        greetingTimeout: SEND_TIMEOUT_MS,
        socketTimeout: SEND_TIMEOUT_MS,
      });
      await sharedTransport.sendMail({ from, ...message });
    },
  };
}

/** Picks the provider from env. `parseEnv` already guarantees the provider's keys are present. */
export function createEmailSender(env: Env, log: Logger = defaultLogger): EmailSender {
  switch (env.EMAIL_PROVIDER) {
    case 'resend':
      return createResendSender(env.RESEND_API_KEY ?? '', env.EMAIL_FROM);
    case 'smtp':
      return createSmtpSender(
        {
          host: env.SMTP_HOST ?? '',
          port: env.SMTP_PORT ?? 587,
          user: env.SMTP_USER ?? '',
          pass: env.SMTP_PASS ?? '',
        },
        env.EMAIL_FROM,
      );
    case 'console':
      return createConsoleSender(log, env.NODE_ENV);
  }
}

/** Collects messages in memory. Tests read `sent`. */
export class MemoryEmailSender implements EmailSender {
  sent: EmailMessage[] = [];

  send(message: EmailMessage): Promise<void> {
    this.sent.push(message);
    return Promise.resolve();
  }

  clear(): void {
    this.sent = [];
  }
}
