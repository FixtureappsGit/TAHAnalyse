/**
 * Auth API — calls Django backend (faqApi).
 *
 * Response format updated for the unified Django app:
 *   Success: HTTP 200 with { token, refresh, admin, user, socket_conn }
 *   Error:   HTTP 4xx with { errors: [{ code, message }] }
 *
 * The old `response_code: 1000/1001` envelope is removed.
 * Axios throws on non-2xx status, so no manual code check needed.
 */

import { faqApi } from "../clients";
import { apiRequest } from "../helper";
import { SocketConn } from "../../../lib/token";
import { CONSTANTS } from "../../../lib/constants";

// ── Request / Response types ──────────────────────────────────────────────────

export interface LoginRequest {
  /** Email or phone number */
  username: string;
  password: string;
}

export interface RegisterRequest {
  full_name: string;
  email: string;
  phone: string;
  password: string;
}

export interface DjangoUser {
  id: string;
  full_name: string;
  email: string;
  phone: string;
}

export interface LoginResponse {
  token: string;
  refresh: string;
  admin: boolean;
  user: DjangoUser;
  socket_conn: SocketConn;
}

export interface RegisterResponse {
  user: DjangoUser;
  account: {
    id: string;
    user_type: string;
    state: string;
  };
}

export interface ForgotPasswordRequest {
  username: string;
}

export interface ResetPasswordRequest {
  code: string;
  new_password: string;
}

export interface ChangePasswordRequest {
  old_password: string;
  new_password: string;
}

export interface ProfileResponse {
  user: DjangoUser;
  account: {
    id: string;
    user_type: string;
    state: string;
    subscription_upto: string;
    alerts: Record<string, unknown>;
  };
}

export interface UpdateProfileRequest {
  full_name?: string;
  email?: string;
  phone?: string;
}

export interface CreditBalanceResponse {
  balance: string;
  user: string;
}

export interface CreditTransaction {
  id: number;
  amount: string;
  remark: string;
  created_at: string;
}

export interface CreditHistoryResponse {
  history: CreditTransaction[];
  total: number;
  limit: number;
  skip: number;
}

export interface AddCreditRequest {
  amount: string;
  remark?: string;
}

export interface AdminAddUserRequest {
  full_name: string;
  email: string;
  phone: string;
  temp_password: string;
}

export interface AdminAddUserResponse {
  user: DjangoUser;
  account: { id: string; user_type: string; state: string };
  force_pwd_change: boolean;
  message: string;
}

export interface AdminResetPasswordRequest {
  new_temp_password: string;
}

// ── Auth endpoints ────────────────────────────────────────────────────────────

export const loginAPI = (payload: LoginRequest) =>
  apiRequest<LoginResponse, LoginRequest>({
    method: "post",
    url: CONSTANTS.API.AUTH.LOGIN,
    data: payload,
    client: faqApi,
  });

export const logoutAPI = () =>
  apiRequest<void>({
    method: "post",
    url: CONSTANTS.API.AUTH.LOGOUT,
    client: faqApi,
  });

export const registerAPI = (payload: RegisterRequest) =>
  apiRequest<RegisterResponse, RegisterRequest>({
    method: "post",
    url: CONSTANTS.API.AUTH.REGISTER,
    data: payload,
    client: faqApi,
  });

export const forgotPasswordAPI = (payload: ForgotPasswordRequest) =>
  apiRequest<{ message: string }, ForgotPasswordRequest>({
    method: "post",
    url: CONSTANTS.API.AUTH.FORGOT_PASSWORD,
    data: payload,
    client: faqApi,
  });

export const resetPasswordAPI = (payload: ResetPasswordRequest) =>
  apiRequest<{ message: string }, ResetPasswordRequest>({
    method: "post",
    url: CONSTANTS.API.AUTH.RESET_PASSWORD,
    data: payload,
    client: faqApi,
  });

export const changePasswordAPI = (payload: ChangePasswordRequest) =>
  apiRequest<{ message: string }, ChangePasswordRequest>({
    method: "post",
    url: CONSTANTS.API.AUTH.CHANGE_PASSWORD,
    data: payload,
    client: faqApi,
  });

// ── Profile endpoints ──────────────────────────────────────────────────────────

export const getProfileAPI = () =>
  apiRequest<ProfileResponse>({
    url: CONSTANTS.API.AUTH.ME,
    client: faqApi,
  });

export const updateProfileAPI = (payload: UpdateProfileRequest) =>
  apiRequest<{ message: string; user: DjangoUser }, UpdateProfileRequest>({
    method: "put",
    url: CONSTANTS.API.AUTH.ME,
    data: payload,
    client: faqApi,
  });

// ── Credits endpoints (self-service) ────────────────────────────────────────────

export const getCreditBalanceAPI = () =>
  apiRequest<CreditBalanceResponse>({
    url: CONSTANTS.API.CREDITS.BALANCE,
    client: faqApi,
  });

export const getCreditHistoryAPI = (params?: { limit?: number; skip?: number }) =>
  apiRequest<CreditHistoryResponse>({
    url: CONSTANTS.API.CREDITS.HISTORY,
    params: params as Record<string, unknown>,
    client: faqApi,
  });

export const addCreditAPI = (payload: AddCreditRequest) =>
  apiRequest<CreditTransaction, AddCreditRequest>({
    method: "post",
    url: CONSTANTS.API.CREDITS.ADD,
    data: payload,
    client: faqApi,
  });

// ── Admin endpoints ────────────────────────────────────────────────────────────

export const adminAddUserAPI = (payload: AdminAddUserRequest) =>
  apiRequest<AdminAddUserResponse, AdminAddUserRequest>({
    method: "post",
    url: CONSTANTS.API.ADMIN.ADD_USER,
    data: payload,
    client: faqApi,
  });

export const adminAddCreditsAPI = (accountId: string, payload: AddCreditRequest) =>
  apiRequest<CreditTransaction, AddCreditRequest>({
    method: "post",
    url: CONSTANTS.API.ADMIN.ADD_CREDITS.replace(":id", accountId),
    data: payload,
    client: faqApi,
  });

export const adminGetCreditBalanceAPI = (accountId: string) =>
  apiRequest<CreditBalanceResponse>({
    url: CONSTANTS.API.ADMIN.CREDIT_BALANCE.replace(":id", accountId),
    client: faqApi,
  });

export const adminGetCreditHistoryAPI = (accountId: string, params?: { limit?: number; skip?: number }) =>
  apiRequest<CreditHistoryResponse>({
    url: CONSTANTS.API.ADMIN.CREDIT_HISTORY.replace(":id", accountId),
    params: params as Record<string, unknown>,
    client: faqApi,
  });

export const adminResetPasswordAPI = (accountId: string, payload: AdminResetPasswordRequest) =>
  apiRequest<{ message: string }, AdminResetPasswordRequest>({
    method: "post",
    url: CONSTANTS.API.ADMIN.RESET_PASSWORD.replace(":id", accountId),
    data: payload,
    client: faqApi,
  });

// ── Health check ─────────────────────────────────────────────────────────────────

export const healthCheckAPI = () =>
  apiRequest<{ status: string }>({
    url: CONSTANTS.API.HEALTH,
    client: faqApi,
  });
