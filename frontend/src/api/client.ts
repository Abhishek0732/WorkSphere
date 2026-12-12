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

export interface SseEventCallbacks {
  onEvent: (event: string, data: unknown) => void;
}

async function streamSseRequest(
  endpoint: string,
  method: 'GET' | 'POST',
  body: unknown | undefined,
  callbacks: SseEventCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const buildHeaders = (token: string | null): Record<string, string> => {
    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
    };
    if (method === 'POST') {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  };

  const url = `${API_BASE_URL}${endpoint}`;
  let response = await fetch(url, {
    method,
    credentials: 'include',
    headers: buildHeaders(activeAccessToken),
    body: method === 'POST' ? JSON.stringify(body) : undefined,
    signal,
  });

  if (response.status === 401 && !endpoint.startsWith('/auth/')) {
    const newToken = await requestTokenRefresh();
    if (newToken) {
      response = await fetch(url, {
        method,
        credentials: 'include',
        headers: buildHeaders(newToken),
        body: method === 'POST' ? JSON.stringify(body) : undefined,
        signal,
      });
    }
  }

  if (!response.ok) {
    const rawText = await response.text();
    let msg = rawText || response.statusText || 'Request failed';
    try {
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      if (typeof parsed.message === 'string') msg = parsed.message;
      else if (typeof parsed.error === 'string') msg = parsed.error;
    } catch {
      // keep rawText
    }
    throw new Error(msg);
  }

  if (!response.body) {
    throw new Error('Streaming is not supported by this browser.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const dispatchFrame = (frame: string) => {
    if (!frame.trim()) return;
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const rawLine of frame.split(/\r?\n/)) {
      if (rawLine.startsWith('event:')) {
        eventName = rawLine.slice(6).trim();
      } else if (rawLine.startsWith('data:')) {
        dataLines.push(rawLine.slice(5).trimStart());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join('\n');
    try {
      callbacks.onEvent(eventName, JSON.parse(rawData));
    } catch {
      callbacks.onEvent(eventName, rawData);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    buffer += decoder.decode(value, { stream: true });

    let sepIdx = buffer.search(/\r?\n\r?\n/);
    while (sepIdx !== -1) {
      const frame = buffer.slice(0, sepIdx);
      const matchLen = buffer.slice(sepIdx).startsWith('\r\n\r\n') ? 4 : 2;
      buffer = buffer.slice(sepIdx + matchLen);
      dispatchFrame(frame);
      sepIdx = buffer.search(/\r?\n\r?\n/);
    }
  }

  buffer += decoder.decode();
  if (buffer.trim()) {
    dispatchFrame(buffer);
  }
}

export function streamSsePost(
  endpoint: string,
  body: unknown,
  callbacks: SseEventCallbacks,
  signal?: AbortSignal
): Promise<void> {
  return streamSseRequest(endpoint, 'POST', body, callbacks, signal);
}

export function streamSseGet(
  endpoint: string,
  callbacks: SseEventCallbacks,
  signal?: AbortSignal
): Promise<void> {
  return streamSseRequest(endpoint, 'GET', undefined, callbacks, signal);
}
