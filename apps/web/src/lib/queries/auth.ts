'use client';

import type {
  AuthResponse,
  AuthUser,
  ForgotPasswordBody,
  LoginBody,
  MessageResponse,
  RegisterBody,
  ResetPasswordBody,
  UpdateProfileBody,
  VerifyEmailBody,
} from '@barber/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from '@/lib/api';

export const meQueryKey = ['auth', 'me'] as const;

/** Current user, or `null` for a guest. A 401 is not an error here. */
export async function fetchMe(): Promise<AuthUser | null> {
  try {
    const { user } = await api.get<AuthResponse>('/api/v1/auth/me');
    return user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export function useMe() {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: fetchMe,
    staleTime: 5 * 60_000,
  });
}

/** `PATCH /auth/me` (task 11.7): own name and phone; the cached session user is replaced on success. */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateProfileBody) => api.patch<AuthResponse>('/api/v1/auth/me', body),
    onSuccess: ({ user }) => {
      queryClient.setQueryData(meQueryKey, user);
    },
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: LoginBody) => api.post<AuthResponse>('/api/v1/auth/login', body),
    onSuccess: ({ user }) => {
      queryClient.setQueryData(meQueryKey, user);
    },
  });
}

export function useRegister() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: RegisterBody) => api.post<AuthResponse>('/api/v1/auth/register', body),
    onSuccess: ({ user }) => {
      queryClient.setQueryData(meQueryKey, user);
    },
  });
}

/** Logs out and wipes every cached query, so no data from the old session survives. */
export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<void>('/api/v1/auth/logout'),
    onSuccess: () => {
      queryClient.clear();
      queryClient.setQueryData(meQueryKey, null);
    },
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (body: ForgotPasswordBody) =>
      api.post<MessageResponse>('/api/v1/auth/forgot-password', body),
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (body: ResetPasswordBody) =>
      api.post<MessageResponse>('/api/v1/auth/reset-password', body),
  });
}

/** `POST /auth/verify-email` (task 2.6). Refreshes `me`, so the banner disappears. */
export function useVerifyEmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: VerifyEmailBody) =>
      api.post<MessageResponse>('/api/v1/auth/verify-email', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meQueryKey }),
  });
}

/** `POST /auth/resend-verification`: emails a new link (3 per hour). */
export function useResendVerification() {
  return useMutation({
    mutationFn: () => api.post<MessageResponse>('/api/v1/auth/resend-verification'),
  });
}
