export type TrustTier = 'NEW' | 'BUILDING' | 'TRUSTED' | 'FLAGGED';

export interface UserProfile {
  id: string;
  piUid: string;
  username: string;
  walletAddress: string | null;
  roundsPaidOnTime: number;
  roundsPaidLate: number;
  roundsDefaulted: number;
  defaultsSettled: number;
  circlesCompleted: number;
  reliabilityScore: number;
  trustTier: TrustTier;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = 'ApiError';
  }
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000').replace(
  /\/$/,
  ''
);

async function request<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    signal: options.signal ?? AbortSignal.timeout(10000),
  });

  if (res.status === 204) {
    return undefined as T;
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    if (res.ok) {
      throw new ApiError(res.status, 'INVALID_JSON', 'Server returned an unexpected non-JSON response');
    }
    data = {};
  }

  if (!res.ok) {
    const errObj = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
    throw new ApiError(
      res.status,
      typeof errObj.code === 'string' ? errObj.code : 'API_ERROR',
      typeof errObj.error === 'string' ? errObj.error : `Request failed (${res.status})`
    );
  }

  return data as T;
}

export function exchangePiToken(accessToken: string): Promise<AuthResponse> {
  return request<AuthResponse>('/api/auth/pi', {
    method: 'POST',
    body: JSON.stringify({ accessToken }),
  });
}

export function fetchCurrentUser(token: string): Promise<{ user: UserProfile }> {
  return request<{ user: UserProfile }>('/api/me', { method: 'GET' }, token);
}
