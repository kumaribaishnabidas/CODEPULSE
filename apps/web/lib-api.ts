import { clearAuthSession } from './lib/session-storage.mjs';

const API = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = sessionStorage.getItem('cp_refresh');
  if (!refreshToken) return null;

  const refreshed = await fetch(`${API}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!refreshed.ok) return null;

  const tokens = await refreshed.json();
  if (typeof tokens.access_token !== 'string' || typeof tokens.refresh_token !== 'string') {
    return null;
  }
  sessionStorage.setItem('cp_access', tokens.access_token);
  sessionStorage.setItem('cp_refresh', tokens.refresh_token);
  return tokens.access_token;
}

export async function authenticatedFetch(path: string, init: RequestInit = {}) {
  const request = (token: string | null) => {
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(`${API}${path}`, { ...init, headers });
  };

  const access = sessionStorage.getItem('cp_access');
  let response = await request(access);
  if (response.status !== 401) return response;

  if (!refreshPromise) {
    refreshPromise = refreshAccessToken().finally(() => {
      refreshPromise = null;
    });
  }

  let newAccess: string | null;
  try {
    newAccess = await refreshPromise;
  } catch {
    throw new Error('Session refresh failed. Check your connection and sign in again.');
  }

  if (!newAccess) {
    clearAuthSession(sessionStorage);
    window.location.href = '/login';
    throw new Error('Your session has expired. Please sign in again.');
  }

  response = await request(newAccess);
  if (response.status === 401) {
    clearAuthSession(sessionStorage);
    window.location.href = '/login';
  }
  return response;
}

export async function authRequest(path: string, body: Record<string, string>) {
  const res = await fetch(`${API}/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Request failed');
  return data;
}
