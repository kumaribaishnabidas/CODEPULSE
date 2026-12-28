'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import WorkspaceSidebar from '../../components/WorkspaceSidebar';
import { authenticatedFetch } from '../../lib-api';

type Profile = { id: string; full_name: string; email: string };

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const response = await authenticatedFetch('/auth/me');
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || 'Unable to load your account profile.');
      setProfile(result);
      setFullName(result.full_name);
      setEmail(result.email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your account profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadProfile(); }, [loadProfile]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await authenticatedFetch('/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: fullName.trim(), email: email.trim() }),
      });
      const result = await response.json();
      if (!response.ok) {
        const detail = Array.isArray(result.detail)
          ? result.detail.map((item: { msg?: string }) => item.msg || 'Invalid profile details').join(' ')
          : result.detail;
        throw new Error(detail || 'Unable to save your profile.');
      }
      setProfile(result);
      setFullName(result.full_name);
      setEmail(result.email);
      setNotice('Your profile changes have been saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your profile.');
    } finally {
      setSaving(false);
    }
  }

  const hasChanges = !!profile && (fullName.trim() !== profile.full_name || email.trim().toLowerCase() !== profile.email);

  return (
    <main className="shell workspace-shell">
      <WorkspaceSidebar active="profile" />
      <section style={{ maxWidth: 900, margin: '8px auto' }}>
        <div className="eyebrow">ACCOUNT</div>
        <h1 style={{ fontFamily: 'Space Grotesk', fontSize: 42, marginBottom: 8 }}>Your profile</h1>
        <p className="muted">Manage the name and email address associated with your CODEPULSE account.</p>
        {loading ? <section className="panel" aria-live="polite"><p className="muted">Loading account details…</p></section> :
          error && !profile ? <section className="panel"><p className="notice" role="alert">{error}</p><button className="btn ghost" onClick={() => void loadProfile()}>Retry profile</button></section> :
          profile ? <form className="panel" style={{ marginTop: 22, display: 'grid', gap: 18 }} onSubmit={saveProfile}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 18 }}>
              <label style={{ display: 'grid', gap: 8 }}>
                <span className="eyebrow">FULL NAME</span>
                <input value={fullName} onChange={event => setFullName(event.target.value)} minLength={2} maxLength={120} required autoComplete="name" />
              </label>
              <label style={{ display: 'grid', gap: 8 }}>
                <span className="eyebrow">EMAIL ADDRESS</span>
                <input type="email" value={email} onChange={event => setEmail(event.target.value)} maxLength={320} required autoComplete="email" />
              </label>
            </div>
            <div>
              <div className="eyebrow">ACCOUNT ID</div>
              <p style={{ fontSize: 13, fontFamily: 'monospace', overflowWrap: 'anywhere' }}>{profile.id}</p>
            </div>
            {error && <p className="notice" role="alert">{error}</p>}
            {notice && <p role="status" style={{ color: '#8fe0b4' }}>{notice}</p>}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', borderTop: '1px solid #24334b', paddingTop: 16 }}>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>Changes apply to your CODEPULSE account profile. Password changes are managed separately.</p>
              <button className="btn" type="submit" disabled={!hasChanges || saving}>{saving ? 'Saving…' : 'Save changes'}</button>
            </div>
          </form> : null}
      </section>
    </main>
  );
}
