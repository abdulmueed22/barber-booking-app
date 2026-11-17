import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema, resetPasswordSchema } from './auth';

const valid = {
  role: 'customer',
  name: 'Ali Raza',
  email: 'ali@example.com',
  phone: '0300 1234567',
  password: 'secret123',
};

describe('registerSchema', () => {
  it('accepts a customer and a barber', () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, role: 'barber' }).success).toBe(true);
  });

  it('rejects role admin', () => {
    expect(registerSchema.safeParse({ ...valid, role: 'admin' }).success).toBe(false);
  });

  it('normalises email', () => {
    const parsed = registerSchema.parse({ ...valid, email: '  Ali@Example.COM ' });
    expect(parsed.email).toBe('ali@example.com');
  });

  it('requires phone', () => {
    const { phone: _phone, ...rest } = valid;
    expect(registerSchema.safeParse(rest).success).toBe(false);
  });

  it('rejects unknown keys', () => {
    expect(registerSchema.safeParse({ ...valid, isAdmin: true }).success).toBe(false);
  });

  it('accepts a 72-character password and rejects 73', () => {
    const p72 = `a1${'x'.repeat(70)}`;
    expect(registerSchema.safeParse({ ...valid, password: p72 }).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, password: `${p72}x` }).success).toBe(false);
  });
});

describe('loginSchema', () => {
  it('accepts any non-empty password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
  });

  it('rejects an empty password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });
});

describe('resetPasswordSchema', () => {
  it('rejects a short token', () => {
    expect(resetPasswordSchema.safeParse({ token: 'abc', password: 'secret123' }).success).toBe(
      false,
    );
  });
});
