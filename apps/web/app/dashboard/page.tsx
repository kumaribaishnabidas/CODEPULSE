'use client';
import { useEffect, useState } from 'react';

export default function Dashboard() {
  const [user,setUser]=useState<{full_name:string;email:string}|null>(null);
  const [error,setError]=useState('');
  useEffect(()=>{
    const token=sessionStorage.getItem('cp_access');
    if(!token){location.href='/login';return;}
    fetch(`${process.env.NEXT_PUBLIC_API_URL||'http://localhost:8000/api/v1'}/auth/me`,{headers:{Authorization:`Bearer ${token}`}})
      .then(async r=>{if(!r.ok)throw new Error('Your session expired. Please sign in again.');setUser(await r.json());})
      .catch(e=>{setError(e.message);sessionStorage.clear();});
  },[]);
  return <main className="shell"><nav className="nav"><a className="brand" href="/">CODE<span>PULSE</span></a><div style={{display:'flex',gap:12}}><a className="btn ghost" href="/settings/integrations">Integrations</a><button className="btn ghost" onClick={()=>{sessionStorage.clear();location.href='/login'}}>Sign out</button></div></nav><section className="hero"><div className="eyebrow">WORKSPACE OVERVIEW</div><h1>{user? `Welcome, ${user.full_name}`:'Loading workspace…'}</h1><p>{error||'Your workspace is ready. Connect GitHub to begin importing real repository activity.'}</p></section><section className="panel"><h2>Repository intelligence</h2><p className="muted">Repository analytics will appear after you connect GitHub and synchronize repository data. No sample metrics are shown here.</p><a className="btn" href="/settings/integrations">Connect GitHub</a></section></main>;
}
