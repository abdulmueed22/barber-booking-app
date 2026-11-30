/** Error codes used in the API error body. Later phases add codes here. */
export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'INVALID_JSON',
  'PAYLOAD_TOO_LARGE',
  'UNAUTHORIZED',
  'INVALID_CREDENTIALS',
  'ACCOUNT_DISABLED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'EMAIL_TAKEN',
  'RESET_TOKEN_INVALID',
  'SLOT_TAKEN',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  // Phase 3: barber shop management
  'NOT_OWNER',
  'NO_SHOP',
  'SHOP_EXISTS',
  'SHOP_INCOMPLETE',
  'INVALID_SHOP_STATUS',
  'PHOTO_LIMIT',
  'INVALID_IMAGE',
  'TIME_OFF_OVERLAP',
  'SERVICE_IN_USE',
  'STAFF_IN_USE',
  'LAST_STAFF',
  'OWNER_STAFF',
  'WRONG_PASSWORD',
  'UPLOADS_UNAVAILABLE',
  'GEOCODE_UNAVAILABLE',
  // Phase 4: public browsing
  'FAVOURITE_LIMIT',
  // Phase 5: slots and booking
  'SERVICE_UNAVAILABLE',
  'STAFF_UNAVAILABLE',
  'SLOT_UNAVAILABLE',
  'BOOKING_OVERLAP',
  'BOOKING_LIMIT',
  'CHANGE_WINDOW_CLOSED',
  'INVALID_BOOKING_STATUS',
  // Phase 6: barber booking management
  'BOOKING_NOT_STARTED',
  // Phase 7: reviews
  'REVIEW_NOT_ALLOWED',
  'REVIEW_EXISTS',
  'REVIEW_EDIT_CLOSED',
  'REVIEW_HIDDEN',
  'REPLY_EXISTS',
  'NO_REPLY',
  'ALREADY_REPORTED',
  // Phase 8: email verification (task 2.6)
  'VERIFY_TOKEN_INVALID',
  'ALREADY_VERIFIED',
  'EMAIL_NOT_VERIFIED',
  // Phase 8: notifications (8.3) and scheduled jobs (8.4)
  'NOTIFICATION_NOT_FOUND',
  'CRON_UNAUTHORIZED',
  'JOBS_DISABLED',
  // Phase 9: admin panel
  'SHOP_NOT_FOUND',
  'SHOP_NOT_SUBMITTED',
  'USER_NOT_FOUND',
  'CANNOT_CHANGE_SELF',
  'INVALID_USER_STATUS',
  'REVIEW_NOT_FOUND',
  'INVALID_REVIEW_STATE',
  'PHOTO_NOT_FOUND',
  'INVALID_PHOTO_STATE',
  'CATEGORY_NOT_FOUND',
  'CATEGORY_EXISTS',
  'CITY_NOT_FOUND',
  'CITY_EXISTS',
  // Phase 10: RAG chatbot
  'CHAT_DISABLED',
  'CHAT_UNAVAILABLE',
  'KB_FILE_TYPE',
  'KB_FILE_TOO_LARGE',
  'KB_EMPTY',
  'KB_BUSY',
  // Phase 11 (Google sign-in)
  'NO_PASSWORD',
  'GOOGLE_DISABLED',
  'KB_NOT_FOUND',
  'MESSAGE_NOT_FOUND',
  'NOT_RATABLE',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** Every API error response has this shape (ARCHITECTURE §5). */
export type ApiErrorBody = {
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown;
  };
};

/** `GET /api/v1/health` body, for both 200 and 503. */
export type HealthResponse = {
  status: 'ok' | 'error';
  db: 'ok' | 'error';
};

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const error = value.error;
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'string' &&
    typeof (error as { message?: unknown }).message === 'string'
  );
}
