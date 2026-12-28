'use client';
import { useEffect, useState } from 'react';
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';
type Repo = {id:string;full_name:string;description:string|null;html_url:string;language:string|null;stars:number;forks:number};
export default function Integrations() {
  const [connected,setConnected]=useState(false),[login,setLogin]=useState(''),[repos,setRepos]=useState<Repo[]>([]);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  async function request(path:string,method='GET') {
    const token=sessionStorage.getItem('cp_access');
    if(!token){window.location.href='/login';throw new Error('Sign in required');}
    const res=await fetch(`${API}/integrations/github${path}`,{method,headers:{Authorization:`Bearer ${token}`}});
    const data=res.status===204?null:await res.json();
    if(!res.ok)throw new Error(data?.detail||'Request failed');
    return data;
  }
  async function load() {
    try { const s=await request('/status');setConnected(s.connected);setLogin(s.login||'');setRepos(await request('/repositories')); }
    catch(e){setError(e instanceof Error?e.message:'Unable to load GitHub status');}
  }
  useEffect(()=>{load();if(new URLSearchParams(window.location.search).get('github')==='connected')setMessage('GitHub account connected successfully.');},[]);
  async function connect(){setBusy(true);setError('');try{const d=await request('/connect');window.location.href=d.authorization_url;}catch(e){setError(e instanceof Error?e.message:'Could not start GitHub connection');setBusy(false);}}
  async function sync(){setBusy(true);setError('');try{const d=await request('/repositories/sync','POST');setMessage(`Synchronized ${d.synced} public repositories.`);await load();}catch(e){setError(e instanceof Error?e.message:'Synchronization failed');}finally{setBusy(false);}}
  async function disconnect(){if(!window.confirm('Disconnect GitHub and remove imported repository metadata?'))return;setBusy(true);try{await request('/disconnect','DELETE');setConnected(false);setLogin('');setRepos([]);setMessage('GitHub disconnected.');}catch(e){setError(e instanceof Error?e.message:'Disconnect failed');}finally{setBusy(false);}}
  return <main className="shell"><nav className="nav"><a className="brand" href="/">CODE<span>PULSE</span></a><a href="/dashboard">Dashboard</a></nav><section style={{maxWidth:850,margin:'70px auto'}}><div className="eyebrow">WORKSPACE SETTINGS</div><h1 style={{fontFamily:'Space Grotesk',fontSize:42}}>GitHub integration</h1><p className="muted">Connect GitHub to import public repository metadata. CODEPULSE currently requests identity and public repository metadata permissions only.</p><div className="panel" style={{marginTop:28}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:16,flexWrap:'wrap'}}><div><strong>{connected?`Connected as @${login}`:'GitHub is not connected'}</strong><p className="muted">{connected?'Your public repository metadata can be synchronized.':'Authorize CODEPULSE using your GitHub account.'}</p></div>{connected?<div style={{display:'flex',gap:10}}><button className="btn" disabled={busy} onClick={sync}>{busy?'Working…':'Sync repositories'}</button><button className="btn ghost" disabled={busy} onClick={disconnect}>Disconnect</button></div>:<button className="btn" disabled={busy} onClick={connect}>{busy?'Connecting…':'Connect GitHub'}</button>}</div>{message&&<p style={{color:'#65e0c1'}}>{message}</p>}{error&&<p className="notice">{error}</p>}</div><h2 style={{fontFamily:'Space Grotesk',marginTop:36}}>Imported repositories ({repos.length})</h2>{repos.length===0?<div className="panel muted">No repositories imported yet. Connect GitHub and synchronize to see your public repositories here.</div>:<div style={{display:'grid',gap:12}}>{repos.map(r=><article className="panel" key={r.id}><div style={{display:'flex',justifyContent:'space-between',gap:12}}><a href={r.html_url} target="_blank" rel="noreferrer"><strong>{r.full_name}</strong></a><span className="muted">{r.language||'—'}</span></div><p className="muted">{r.description||'No description provided.'}</p><small className="muted">★ {r.stars} · Forks {r.forks}</small></article>)}</div>}</section></main>;
}
