import { AxiosError } from "axios";

/**
 * Error response shapes supported by the unified Django backend:
 *
 *   faq/ endpoints (legacy service layer):
 *     { "errors": [{ "code": "FAQ.x.x.x.x", "message": "Human-readable message" }] }
 *
 *   /api/ endpoints (accounts app):
 *     { "detail": "Simple error message" }
 *     or { "errors": [{ "code": "...", "message": "..." }] }
 */

interface APIErrorItem {
  code?: string;
  message?: string;
}

interface APIErrorResponse {
  errors?: APIErrorItem[];
  detail?: string;
  message?: string;
  error?: string;
}

export const getAPIError = (error: unknown): string => {
  const err = error as AxiosError<APIErrorResponse>;
  const data = err?.response?.data;

  // New format: { "errors": [{ "message": "..." }] }
  if (data?.errors && Array.isArray(data.errors) && data.errors.length > 0) {
    return data.errors.map((e) => e.message || e.code || "Unknown error").join(", ");
  }

  // Simple detail format: { "detail": "..." }
  if (data?.detail) {
    return data.detail;
  }

  // Fallback formats
  return (
    data?.message ||
    data?.error ||
    err?.message ||
    "Something went wrong"
  );
};
