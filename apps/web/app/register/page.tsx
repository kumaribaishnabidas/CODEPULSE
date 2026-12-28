'use client';
import { useState } from 'react';
import { authRequest } from '../../lib-api';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Create account', robots: { index: false, follow: false } };

export default function Register() {
  const [name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState('');
  const [showPassword,setShowPassword]=useState(false);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e:React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const d=await authRequest('register',{full_name:name,email,password});
      sessionStorage.setItem('cp_access',d.access_token); sessionStorage.setItem('cp_refresh',d.refresh_token);
      window.location.href='/dashboard';
    } catch(x) { setError(x instanceof Error?x.message:'Unable to register'); }
    finally { setBusy(false); }
  }
  return <main className="shell"><a className="brand" href="/">CODE<span>PULSE</span></a><form className="panel form" onSubmit={submit}>
    <div className="eyebrow">START BUILDING WITH SIGNAL</div><h1>Create account</h1>
    <label>Full name<input autoComplete="name" required minLength={2} value={name} onChange={e=>setName(e.target.value)}/></label>
    <label>Email<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
    <label>Password<input type={showPassword?'text':'password'} autoComplete="new-password" required minLength={10} value={password} onChange={e=>setPassword(e.target.value)}/></label>
    <label><input type="checkbox" checked={showPassword} onChange={e=>setShowPassword(e.target.checked)}/> Show password</label>
    <p className="muted">Use at least 10 characters for your password.</p>
    {error&&<div className="notice" role="alert" aria-live="polite">{error}</div>}
    <button className="btn" disabled={busy}>{busy?'Creating…':'Create account'}</button>
    <p className="muted">Already registered? <a href="/login">Sign in</a></p>
  </form></main>;
}
