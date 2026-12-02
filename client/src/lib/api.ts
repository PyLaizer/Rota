export type TrustTier = 'NEW' | 'BUILDING' | 'TRUSTED' | 'FLAGGED';
export type CircleFrequency = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
export type CircleStatus = 'PENDING_FEE' | 'RECRUITING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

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

export interface CreateCirclePayload {
  name: string;
  description?: string;
  contributionAmount: string;
  frequency: CircleFrequency;
  maxMembers: number;
  gracePeriodHours?: number;
  minReliabilityScore?: number;
  organizerPayoutPosition?: number;
}

export interface CircleSummary {
  id: string;
  name: string;
  description: string | null;
  inviteCode: string;
  contributionAmount: string;
  frequency: CircleFrequency;
  maxMembers: number;
  activeMemberCount: number;
  status: CircleStatus;
  myRole: 'ORGANIZER' | 'MEMBER';
  myPayoutPosition: number | null;
  currentRound: {
    id: string;
    roundNumber: number;
    status: string;
    dueAt: string;
    recipient: { id: string; username: string };
  } | null;
  createdAt: string;
}

export interface InvitePreviewUser {
  id: string;
  username: string;
  roundsPaidOnTime: number;
  roundsPaidLate: number;
  roundsDefaulted: number;
  defaultsSettled: number;
  circlesCompleted: number;
  reliabilityScore: number;
  trustTier: TrustTier;
}

export interface InvitePreview {
  id: string;
  name: string;
  description: string | null;
  inviteCode: string;
  status: CircleStatus;
  contributionAmount: string;
  frequency: CircleFrequency;
  maxMembers: number;
  gracePeriodHours: number;
  minReliabilityScore: number;
  charterVersion: number;
  charterHash: string | null;
  creator: InvitePreviewUser;
  members: Array<{
    role: 'ORGANIZER' | 'MEMBER';
    payoutPosition: number | null;
    charterAcceptedAt: string | null;
    user: InvitePreviewUser;
  }>;
  openPositions: number[];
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

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
  timeoutMs = 12000
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  // AbortController + setTimeout for full compatibility with older Pi Browser Android WebViews
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: options.signal ?? controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    if (res.ok) {
      throw new ApiError(
        res.status,
        'INVALID_JSON',
        'Server returned an unexpected non-JSON response'
      );
    }
    data = {};
  }

  if (!res.ok) {
    const errObj =
      typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
    throw new ApiError(
      res.status,
      typeof errObj.code === 'string' ? errObj.code : 'API_ERROR',
      typeof errObj.error === 'string' ? errObj.error : `Request failed (${res.status})`
    );
  }

  return data as T;
}

// --- Auth ---

export function exchangePiToken(accessToken: string): Promise<AuthResponse> {
  return request<AuthResponse>('/api/auth/pi', {
    method: 'POST',
    body: JSON.stringify({ accessToken }),
  });
}

export function fetchCurrentUser(token: string): Promise<{ user: UserProfile }> {
  return request<{ user: UserProfile }>('/api/me', { method: 'GET' }, token);
}

// --- Pi U2A Setup Fee Payments ---

export function approveSetupFee(
  token: string,
  paymentId: string
): Promise<{ paymentId: string; circleId: string; status: string }> {
  return request(
    '/api/payments/setup-fee/approve',
    { method: 'POST', body: JSON.stringify({ paymentId }) },
    token,
    30000
  );
}

export function completeSetupFee(
  token: string,
  paymentId: string,
  txid: string
): Promise<{ paymentId: string; circleId: string; txHash: string; circleStatus: string }> {
  return request(
    '/api/payments/setup-fee/complete',
    { method: 'POST', body: JSON.stringify({ paymentId, txid }) },
    token,
    30000
  );
}

export function reportIncompletePayment(
  token: string,
  paymentId: string
): Promise<{ paymentId: string; resolution: 'COMPLETED' | 'CANCELLED' | 'PENDING' }> {
  return request(
    '/api/payments/incomplete',
    { method: 'POST', body: JSON.stringify({ paymentId }) },
    token,
    30000
  );
}

// --- Circles ---

export function listCircles(token: string): Promise<{ circles: CircleSummary[] }> {
  return request('/api/circles', { method: 'GET' }, token);
}

export function createCircle(
  token: string,
  payload: CreateCirclePayload
): Promise<{ circle: Record<string, unknown>; setupFeePi: string }> {
  return request(
    '/api/circles',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export function getCircleDetail(
  token: string,
  circleId: string
): Promise<{ circle: Record<string, unknown>; setupFeePi: string }> {
  return request(`/api/circles/${encodeURIComponent(circleId)}`, { method: 'GET' }, token);
}

export function getCircleByInviteCode(inviteCode: string): Promise<{ circle: InvitePreview }> {
  return request(`/api/circles/invite/${encodeURIComponent(inviteCode)}`, { method: 'GET' });
}

export function joinCircle(
  token: string,
  circleId: string,
  payoutPosition: number,
  charterHash: string
): Promise<{ membership: Record<string, unknown> }> {
  return request(
    `/api/circles/${encodeURIComponent(circleId)}/join`,
    { method: 'POST', body: JSON.stringify({ payoutPosition, charterHash }) },
    token
  );
}

export function createVouch(
  token: string,
  circleId: string,
  voucheeUsername: string
): Promise<{ vouch: Record<string, unknown> }> {
  return request(
    `/api/circles/${encodeURIComponent(circleId)}/vouch`,
    { method: 'POST', body: JSON.stringify({ voucheeUsername }) },
    token
  );
}

export function activateCircle(
  token: string,
  circleId: string,
  startDate?: string
): Promise<{ circle: Record<string, unknown>; roundCount: number }> {
  return request(
    `/api/circles/${encodeURIComponent(circleId)}/activate`,
    { method: 'POST', body: JSON.stringify(startDate ? { startDate } : {}) },
    token
  );
}
