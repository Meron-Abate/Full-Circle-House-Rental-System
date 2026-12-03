export interface AuthUser {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  status: 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED';
  emailVerifiedAt: string | null;
  roles: string[];
}

interface Session {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

const REFRESH_KEY = 'hrp.refreshToken';

/**
 * Session handling for the web app. The access token lives in memory only.
 * The refresh token is kept in localStorage so a reload does not sign the user out.
 * (Moving it to an httpOnly cookie is a Stage 4 follow-up; see docs/stage-4-public-web.md.)
 */
export function useAuth() {
  const { apiBase, errorMessage } = useApi();

  const user = useState<AuthUser | null>('auth:user', () => null);
  const accessToken = useState<string | null>('auth:access', () => null);
  const restored = useState<boolean>('auth:restored', () => false);

  const isSignedIn = computed(() => user.value !== null);
  const isAdmin = computed(() => (user.value?.roles ?? []).some((r) => r !== 'RENTER' && r !== 'LANDLORD'));

  function saveRefresh(token: string | null): void {
    if (!import.meta.client) return;
    if (token) localStorage.setItem(REFRESH_KEY, token);
    else localStorage.removeItem(REFRESH_KEY);
  }

  function apply(session: Session): void {
    accessToken.value = session.accessToken;
    user.value = session.user;
    saveRefresh(session.refreshToken);
  }

  function clear(): void {
    accessToken.value = null;
    user.value = null;
    saveRefresh(null);
  }

  async function login(email: string, password: string): Promise<void> {
    const session = await $fetch<Session>(`${apiBase}/auth/login`, {
      method: 'POST',
      body: { email, password },
    });
    apply(session);
  }

  async function register(input: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    accountType: 'RENTER' | 'LANDLORD';
  }): Promise<void> {
    const session = await $fetch<Session>(`${apiBase}/auth/register`, { method: 'POST', body: input });
    apply(session);
  }

  async function logout(): Promise<void> {
    const refreshToken = import.meta.client ? localStorage.getItem(REFRESH_KEY) : null;
    if (refreshToken) {
      await $fetch(`${apiBase}/auth/logout`, { method: 'POST', body: { refreshToken } }).catch(
        () => undefined,
      );
    }
    clear();
  }

  /** Exchanges the stored refresh token for a new session. Called once on load, and on 401. */
  async function refresh(): Promise<boolean> {
    const refreshToken = import.meta.client ? localStorage.getItem(REFRESH_KEY) : null;
    if (!refreshToken) return false;
    try {
      const session = await $fetch<Session>(`${apiBase}/auth/refresh`, {
        method: 'POST',
        body: { refreshToken },
      });
      apply(session);
      return true;
    } catch {
      clear();
      return false;
    }
  }

  /** Runs once in the browser at startup. */
  async function restore(): Promise<void> {
    if (restored.value) return;
    restored.value = true;
    if (import.meta.client) await refresh();
  }

  /** Authenticated request. Retries once after a refresh if the access token has expired. */
  async function authed<T>(
    path: string,
    options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; form?: FormData } = {},
  ): Promise<T> {
    const call = () =>
      $fetch<T>(`${apiBase}${path}`, {
        method: options.method ?? 'GET',
        // A FormData body is sent as multipart; the browser sets the boundary.
        body: (options.form ?? options.body) as Record<string, unknown> | undefined,
        headers: accessToken.value ? { Authorization: `Bearer ${accessToken.value}` } : undefined,
      });
    try {
      return await call();
    } catch (err) {
      if ((err as { statusCode?: number }).statusCode === 401 && (await refresh())) {
        return call();
      }
      throw err;
    }
  }

  /**
   * Opens a protected file (for example a private document) in a new tab. The file is fetched with
   * the access token and shown from a short-lived local URL, so no link to it is ever shared.
   */
  async function openFile(path: string): Promise<void> {
    const res = await fetch(`${apiBase}${path}`, {
      headers: accessToken.value ? { Authorization: `Bearer ${accessToken.value}` } : {},
    });
    if (!res.ok) throw new Error(`File request failed (${res.status})`);
    const url = URL.createObjectURL(await res.blob());
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return {
    user,
    isSignedIn,
    isAdmin,
    login,
    register,
    logout,
    restore,
    authed,
    openFile,
    errorMessage,
  };
}
