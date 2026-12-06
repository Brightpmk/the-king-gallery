import "server-only";

export type AppErrorCode =
  | "VALIDATION_ERROR"
  | "AUTHENTICATION_REQUIRED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "QUOTE_CHANGED"
  | "PAYLOAD_TOO_LARGE"
  | "RATE_LIMITED"
  | "STORAGE_ERROR"
  | "DATABASE_ERROR"
  | "CONFIGURATION_ERROR"
  | "INTERNAL_ERROR";

export type LatestQuoteSnapshot = {
  itemCount: number;
  merchandiseSubtotalThb: number;
  discountThb: number;
  netMerchandiseThb: number;
  shippingFeeThb: number;
  totalThb: number;
};

export type AppErrorOptions = {
  code?: AppErrorCode;
  status?: number;
  fieldErrors?: Record<string, string>;
  latestQuote?: LatestQuoteSnapshot;
  retryAfterSeconds?: number;
  expose?: boolean;
  cause?: unknown;
};

/**
 * Base operational error with explicit HTTP status and safe client messaging.
 * Internal causes are never serialized to HTTP responses.
 */
export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  readonly fieldErrors: Record<string, string>;
  readonly latestQuote?: LatestQuoteSnapshot;
  readonly retryAfterSeconds?: number;
  readonly expose: boolean;

  constructor(message: string, options: AppErrorOptions = {}) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "AppError";
    this.code = options.code ?? "INTERNAL_ERROR";
    this.status = options.status ?? 500;
    this.fieldErrors = options.fieldErrors ?? {};
    this.latestQuote = options.latestQuote;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.expose = options.expose ?? this.status < 500;
  }
}

export class ValidationError extends AppError {
  constructor(
    message: string,
    fieldErrors: Record<string, string> = {},
    status: 400 | 422 = 400
  ) {
    super(message, {
      code: "VALIDATION_ERROR",
      status,
      fieldErrors,
      expose: true
    });
    this.name = "ValidationError";
  }
}

export class AuthenticationError extends AppError {
  constructor(message = "Authentication required.") {
    super(message, {
      code: "AUTHENTICATION_REQUIRED",
      status: 401,
      expose: true
    });
    this.name = "AuthenticationError";
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Request forbidden.") {
    super(message, {
      code: "FORBIDDEN",
      status: 403,
      expose: true
    });
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Requested resource was not found.") {
    super(message, {
      code: "NOT_FOUND",
      status: 404,
      expose: true
    });
    this.name = "NotFoundError";
  }
}

export class ConflictError extends AppError {
  constructor(message = "The request conflicts with the current state.") {
    super(message, {
      code: "CONFLICT",
      status: 409,
      expose: true
    });
    this.name = "ConflictError";
  }
}

export class QuoteChangedError extends AppError {
  constructor(
    message = "ราคาหรือเงื่อนไขการจัดส่งมีการเปลี่ยนแปลง กรุณาตรวจสอบยอดชำระล่าสุดก่อนยืนยันคำสั่งซื้อ",
    latestQuote?: LatestQuoteSnapshot
  ) {
    super(message, {
      code: "QUOTE_CHANGED",
      status: 409,
      latestQuote,
      expose: true
    });
    this.name = "QuoteChangedError";
  }
}

export class RateLimitError extends AppError {
  constructor(
    message = "Too many requests. Please try again later.",
    retryAfterSeconds?: number
  ) {
    super(message, {
      code: "RATE_LIMITED",
      status: 429,
      retryAfterSeconds,
      expose: true
    });
    this.name = "RateLimitError";
  }
}

export class StorageError extends AppError {
  constructor(
    message = "Storage service is temporarily unavailable.",
    cause?: unknown
  ) {
    super(message, {
      code: "STORAGE_ERROR",
      status: 502,
      expose: true,
      cause
    });
    this.name = "StorageError";
  }
}

export class DatabaseError extends AppError {
  constructor(
    message = "Database service is temporarily unavailable.",
    cause?: unknown
  ) {
    super(message, {
      code: "DATABASE_ERROR",
      status: 503,
      expose: true,
      cause
    });
    this.name = "DatabaseError";
  }
}

export type SafeDatabaseDiagnostics = {
  operation: string;
  code?: string;
  message: string;
};

const KNOWN_DB_ERROR_DESCRIPTIONS: Record<string, string> = {
  "23502": "Required database field is null.",
  "23503": "Foreign key constraint failed.",
  "23505": "Unique constraint failed.",
  "23514": "Check constraint failed.",
  "22P02": "Invalid database input syntax.",
  "22003": "Database numeric value out of range.",
  "42501": "Database permission denied.",
  PGRST202: "RPC signature is missing from the schema cache.",
  PGRST203: "RPC signature is ambiguous."
};

/**
 * Extracts only recognized PostgreSQL / PostgREST error codes and fixed
 * descriptions so logs never expose raw row values, PII, or storage refs.
 */
export function extractSafeDatabaseDiagnostics(
  error: unknown,
  operation: string
): SafeDatabaseDiagnostics {
  const source =
    error !== null && typeof error === "object"
      ? (error as Record<string, unknown>)
      : {};
  const rawCode = source.code;
  const code =
    typeof rawCode === "string" && /^(?:[0-9A-Z]{5}|PGRST\d{3})$/.test(rawCode)
      ? rawCode
      : undefined;

  return {
    operation,
    ...(code ? { code } : {}),
    message:
      (code ? KNOWN_DB_ERROR_DESCRIPTIONS[code] : undefined) ??
      "Supabase operation failed."
  };
}

/**
 * Converts any thrown error into a consistent, PII-free JSON Response.
 */
export function toSafeErrorResponse(
  error: unknown,
  fallbackMessage = "An unexpected error occurred."
): Response {
  if (error instanceof AppError) {
    const body: {
      ok: false;
      code: AppErrorCode;
      message: string;
      fieldErrors?: Record<string, string>;
      latestQuote?: LatestQuoteSnapshot;
    } = {
      ok: false,
      code: error.code,
      message: error.expose ? error.message : fallbackMessage
    };

    if (Object.keys(error.fieldErrors).length > 0) {
      body.fieldErrors = error.fieldErrors;
    }

    if (error.latestQuote) {
      body.latestQuote = error.latestQuote;
    }

    const headers: Record<string, string> = {
      "Cache-Control": "private, no-store, max-age=0"
    };
    if (
      typeof error.retryAfterSeconds === "number" &&
      Number.isFinite(error.retryAfterSeconds) &&
      error.retryAfterSeconds > 0
    ) {
      headers["Retry-After"] = String(Math.ceil(error.retryAfterSeconds));
    }

    return Response.json(body, {
      status: error.status,
      headers
    });
  }

  return Response.json(
    {
      ok: false,
      code: "INTERNAL_ERROR" satisfies AppErrorCode,
      message: fallbackMessage
    },
    {
      status: 500,
      headers: { "Cache-Control": "private, no-store, max-age=0" }
    }
  );
}
