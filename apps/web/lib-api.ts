const API = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

export async function authenticatedFetch(path: string, init: RequestInit = {}) {
  const access = sessionStorage.getItem('cp_access');
  const request = (token: string | null) => {
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(`${API}${path}`, { ...init, headers });
  };

  let response = await request(access);
  if (response.status !== 401) return response;

  const refreshToken = sessionStorage.getItem('cp_refresh');
  if (!refreshToken) {
    sessionStorage.clear();
    window.location.href = '/login';
    return response;
  }

  let refreshed: Response;
  try {
    refreshed = await fetch(`${API}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  } catch {
    throw new Error('Session refresh failed. Check your connection and sign in again.');
  }

  if (!refreshed.ok) {
    sessionStorage.clear();
    window.location.href = '/login';
    throw new Error('Your session has expired. Please sign in again.');
  }

  const tokens = await refreshed.json();
  if (!tokens.access_token || !tokens.refresh_token) {
    sessionStorage.clear();
    window.location.href = '/login';
    throw new Error('The session refresh response was invalid. Please sign in again.');
  }
  sessionStorage.setItem('cp_access', tokens.access_token);
  sessionStorage.setItem('cp_refresh', tokens.refresh_token);

  response = await request(tokens.access_token);
  if (response.status === 401) {
    sessionStorage.clear();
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
