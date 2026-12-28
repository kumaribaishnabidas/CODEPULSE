const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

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
