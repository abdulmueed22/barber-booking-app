/** Moved to `@barber/shared` in task 11.6 so the API's Google sign-in uses the same redirect rules. */
export {
  GUEST_ONLY_PATHS,
  PROTECTED_PREFIXES,
  homeFor,
  isGuestOnly,
  postAuthTarget,
  requiredRoleFor,
  safeNext,
} from '@barber/shared';
