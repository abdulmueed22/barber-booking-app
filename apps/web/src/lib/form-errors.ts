import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '@/lib/api';

/** Message for a form-level alert, by API error code. */
export function authErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'INVALID_CREDENTIALS':
        return 'Email or password is incorrect';
      case 'ACCOUNT_DISABLED':
        return 'This account has been deactivated. Contact support.';
      case 'RATE_LIMITED':
        return 'Too many attempts. Try again in a minute.';
      case 'RESET_TOKEN_INVALID':
        return 'This reset link is invalid or has expired.';
      case 'NETWORK_ERROR':
        return 'Could not reach the server. Check your connection and try again.';
      default:
        break;
    }
  }
  return 'Something went wrong. Please try again.';
}

function fieldErrorsOf(details: unknown): Record<string, string[]> {
  if (typeof details !== 'object' || details === null || !('fieldErrors' in details)) return {};
  const fieldErrors = details.fieldErrors;
  return typeof fieldErrors === 'object' && fieldErrors !== null
    ? (fieldErrors as Record<string, string[]>)
    : {};
}

/**
 * Puts server validation errors on their fields. Returns true when at least one field got an
 * error, so the caller can skip the form-level alert.
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: ReadonlyArray<Path<T>>,
): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.code === 'EMAIL_TAKEN' && fields.includes('email' as Path<T>)) {
    setError('email' as Path<T>, { type: 'server', message: error.message }, { shouldFocus: true });
    return true;
  }
  if (error.code !== 'VALIDATION_ERROR') return false;
  let applied = false;
  for (const [name, messages] of Object.entries(fieldErrorsOf(error.details))) {
    const message = messages[0];
    if (message && fields.includes(name as Path<T>)) {
      setError(name as Path<T>, { type: 'server', message }, { shouldFocus: !applied });
      applied = true;
    }
  }
  return applied;
}

/** The API's own message for known errors, else a generic one. Used by the barber editors. */
export function apiErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (error instanceof ApiError) {
    if (error.code === 'NETWORK_ERROR') {
      return 'Could not reach the server. Check your connection and try again.';
    }
    if (error.code !== 'INTERNAL_ERROR' && error.code !== 'UNKNOWN_ERROR') return error.message;
  }
  return fallback;
}
