import type {
  ChangePasswordBody,
  ForgotPasswordBody,
  LoginBody,
  MessageResponse,
  RegisterBody,
  ResetPasswordBody,
  UpdateProfileBody,
  VerifyEmailBody,
} from '@barber/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/errors';
import { REFRESH_COOKIE, clearAuthCookies, setAuthCookies } from './cookies';
import type { AuthService } from './service';

function refreshCookie(cookies: unknown): string | undefined {
  if (typeof cookies !== 'object' || cookies === null) return undefined;
  const value = (cookies as Record<string, unknown>)[REFRESH_COOKIE];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function createAuthController(service: AuthService) {
  const register: RequestHandler = async (req, res) => {
    const { user, session } = await service.register(req.body as RegisterBody);
    setAuthCookies(res, session);
    res.status(201).json({ user });
  };

  const login: RequestHandler = async (req, res) => {
    const { user, session } = await service.login(req.body as LoginBody);
    setAuthCookies(res, session);
    res.status(200).json({ user });
  };

  const refresh: RequestHandler = async (req, res) => {
    try {
      const { user, session } = await service.refresh(refreshCookie(req.cookies));
      setAuthCookies(res, session);
      res.status(200).json({ user });
    } catch (error) {
      if (error instanceof AppError && error.status === 401) clearAuthCookies(res);
      throw error;
    }
  };

  const logout: RequestHandler = async (req, res) => {
    await service.logout(refreshCookie(req.cookies));
    clearAuthCookies(res);
    res.status(204).end();
  };

  const me: RequestHandler = async (req, res) => {
    // `authenticate` runs first, so req.user is set.
    const user = await service.me(req.user!.id);
    res.status(200).json({ user });
  };

  const updateProfile: RequestHandler = async (req, res) => {
    const user = await service.updateProfile(req.user!.id, req.body as UpdateProfileBody);
    res.status(200).json({ user });
  };

  const forgotPassword: RequestHandler = async (req, res) => {
    await service.forgotPassword(req.body as ForgotPasswordBody);
    const body: MessageResponse = {
      message: 'If an account exists for this email, we sent a reset link.',
    };
    res.status(202).json(body);
  };

  const resetPassword: RequestHandler = async (req, res) => {
    await service.resetPassword(req.body as ResetPasswordBody);
    clearAuthCookies(res);
    const body: MessageResponse = { message: 'Password updated. Please log in.' };
    res.status(200).json(body);
  };

  const changePassword: RequestHandler = async (req, res) => {
    const session = await service.changePassword(req.user!.id, req.body as ChangePasswordBody);
    setAuthCookies(res, session);
    const body: MessageResponse = {
      message: 'Password changed. Other devices were logged out.',
    };
    res.status(200).json(body);
  };

  const verifyEmail: RequestHandler = async (req, res) => {
    await service.verifyEmail(req.body as VerifyEmailBody);
    const body: MessageResponse = { message: 'Email verified' };
    res.status(200).json(body);
  };

  const resendVerification: RequestHandler = async (req, res) => {
    await service.resendVerification(req.user!.id);
    const body: MessageResponse = { message: 'We sent a new verification link to your email.' };
    res.status(202).json(body);
  };

  return {
    verifyEmail,
    resendVerification,
    register,
    login,
    refresh,
    logout,
    me,
    updateProfile,
    forgotPassword,
    resetPassword,
    changePassword,
  };
}
