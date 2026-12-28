'use client';
import { useState } from 'react';
import { authRequest } from '../../lib-api';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false, follow: false } };

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const d = await authRequest('login', { email, password });
      sessionStorage.setItem('cp_access', d.access_token);
      sessionStorage.setItem('cp_refresh', d.refresh_token);
      window.location.href = '/dashboard';
    } catch (x) { setError(x instanceof Error ? x.message : 'Unable to sign in'); }
    finally { setBusy(false); }
  }
  return <main className="shell"><a className="brand" href="/">CODE<span>PULSE</span></a><form className="panel form" onSubmit={submit}><div className="eyebrow">WELCOME BACK</div><h1>Sign in</h1><label>Email<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type={show?'text':'password'} autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label><label><input type="checkbox" checked={show} onChange={e=>setShow(e.target.checked)}/> Show password</label>{error&&<div className="notice" role="alert" aria-live="polite">{error}</div>}<button className="btn" disabled={busy}>{busy?'Signing in…':'Sign in'}</button><p className="muted">New here? <a href="/register">Create an account</a></p></form></main>;
}
