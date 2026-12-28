'use client';

import { useCallback, useEffect, useState } from 'react';
import WorkspaceSidebar from '../../components/WorkspaceSidebar';
import { authenticatedFetch } from '../../lib-api';

type Profile = { id: string; full_name: string; email: string };

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await authenticatedFetch('/auth/me');
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || 'Unable to load your account profile.');
      setProfile(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your account profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadProfile(); }, [loadProfile]);

  return (
    <main className="shell workspace-shell">
      <WorkspaceSidebar active="profile" />
      <section style={{ maxWidth: 900, margin: '8px auto' }}>
        <div className="eyebrow">ACCOUNT</div>
        <h1 style={{ fontFamily: 'Space Grotesk', fontSize: 42, marginBottom: 8 }}>Your profile</h1>
        <p className="muted">Account information returned by your authenticated CODEPULSE session.</p>
        {loading ? <section className="panel" aria-live="polite"><p className="muted">Loading account details…</p></section> :
          error ? <section className="panel"><p className="notice" role="alert">{error}</p><button className="btn ghost" onClick={() => void loadProfile()}>Retry profile</button></section> :
          profile ? <section className="panel" style={{ marginTop: 22 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 18 }}>
              <div><div className="eyebrow">FULL NAME</div><p style={{ fontSize: 18, fontWeight: 600 }}>{profile.full_name}</p></div>
              <div><div className="eyebrow">EMAIL ADDRESS</div><p style={{ fontSize: 18, fontWeight: 600, overflowWrap: 'anywhere' }}>{profile.email}</p></div>
              <div><div className="eyebrow">ACCOUNT ID</div><p style={{ fontSize: 13, fontFamily: 'monospace', overflowWrap: 'anywhere' }}>{profile.id}</p></div>
            </div>
            <p className="muted" style={{ borderTop: '1px solid #24334b', paddingTop: 16, marginTop: 16 }}>
              Profile details are currently read-only. Editing account information is not available in this release.
            </p>
          </section> : null}
      </section>
    </main>
  );
}
