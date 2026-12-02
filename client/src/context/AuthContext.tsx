import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ApiError,
  exchangePiToken,
  fetchCurrentUser,
  reportIncompletePayment,
  type UserProfile,
} from '../lib/api';
import { authenticateWithPi } from '../lib/piSdk';

const TOKEN_STORAGE_KEY = 'rota_session_token';

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  error: string | null;
  signInWithPi: () => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(token));
  const [error, setError] = useState<string | null>(null);
  const hasHydratedRef = useRef(false);

  useEffect(() => {
    if (hasHydratedRef.current) return;
    hasHydratedRef.current = true;

    if (!token) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    fetchCurrentUser(token)
      .then((res) => {
        if (!cancelled) {
          setUser(res.user);
          setError(null);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          setToken(null);
          setUser(null);
          try {
            sessionStorage.removeItem(TOKEN_STORAGE_KEY);
          } catch {
            // ignore storage errors
          }
        } else {
          setError(err instanceof Error ? err.message : 'Unable to verify session');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const signInWithPi = useCallback(async () => {
    setLoading(true);
    setError(null);
    const incompletePaymentIds: string[] = [];

    try {
      const piAuth = await authenticateWithPi((payment) => {
        if (
          typeof payment === 'object' &&
          payment !== null &&
          typeof (payment as Record<string, unknown>).identifier === 'string'
        ) {
          incompletePaymentIds.push((payment as Record<string, unknown>).identifier as string);
        }
      });

      const result = await exchangePiToken(piAuth.accessToken);
      setToken(result.token);
      setUser(result.user);
      try {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, result.token);
      } catch {
        // ignore storage errors
      }

      // Resolve any incomplete Pi payments reported during authentication
      for (const paymentId of incompletePaymentIds) {
        reportIncompletePayment(result.token, paymentId).catch(() => {
          // Non-fatal on login; user can retry if needed
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pi sign-in failed');
    } finally {
      setLoading(false);
    }
  }, []);

  const signOut = useCallback(() => {
    setToken(null);
    setUser(null);
    setError(null);
    try {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const value = useMemo(
    () => ({ user, token, loading, error, signInWithPi, signOut }),
    [user, token, loading, error, signInWithPi, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
