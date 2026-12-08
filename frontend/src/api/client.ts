const API_BASE_URL = '/api/v1';

let activeAccessToken: string | null = sessionStorage.getItem('worksphere_token');

export const setAccessToken = (token: string | null) => {
  activeAccessToken = token;
  if (token) {
    sessionStorage.setItem('worksphere_token', token);
  } else {
    sessionStorage.removeItem('worksphere_token');
  }
};

export const getAccessToken = () => activeAccessToken;

interface RequestOptions extends RequestInit {
  skipAuth?: boolean;
}

// Global deduplicated token refresh promise to prevent duplicate refresh calls (e.g. StrictMode, parallel queries)
let activeRefreshPromise: Promise<string | null> | null = null;

export const requestTokenRefresh = async (): Promise<string | null> => {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });

      if (refreshRes.ok) {
        const refreshData = await refreshRes.json();
        const newToken = refreshData.data.accessToken;
        setAccessToken(newToken);
        if (refreshData.data.user) {
          sessionStorage.setItem('worksphere_user', JSON.stringify(refreshData.data.user));
        }
        return newToken;
      } else {
        setAccessToken(null);
        sessionStorage.removeItem('worksphere_user');
        window.dispatchEvent(new CustomEvent('auth:expired'));
        return null;
      }
    } catch {
      setAccessToken(null);
      sessionStorage.removeItem('worksphere_user');
      window.dispatchEvent(new CustomEvent('auth:expired'));
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
};

export async function apiFetch<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { skipAuth = false, headers = {}, ...rest } = options;

  const reqHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string>),
  };

  if (!skipAuth && activeAccessToken) {
    reqHeaders['Authorization'] = `Bearer ${activeAccessToken}`;
  }

  const url = `${API_BASE_URL}${endpoint}`;
  let response = await fetch(url, {
    credentials: 'include',
    headers: reqHeaders,
    ...rest,
  });

  // If unauthorized and we had a token, perform synchronized refresh once
  if (response.status === 401 && !skipAuth && !endpoint.startsWith('/auth/')) {
    const newToken = await requestTokenRefresh();
    if (newToken) {
      reqHeaders['Authorization'] = `Bearer ${newToken}`;
      // Retry original request with new token
      response = await fetch(url, {
        credentials: 'include',
        headers: reqHeaders,
        ...rest,
      });
    }
  }

  const rawText = await response.text();
  let data: Record<string, unknown> | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const message =
      (data && (typeof data.message === 'string' ? data.message : typeof data.error === 'string' ? data.error : null)) ||
      rawText ||
      response.statusText ||
      'Request failed';
    throw new Error(message);
  }

  if (!data) {
    return undefined as T;
  }

  return (data.data !== undefined ? data.data : data) as T;
}
