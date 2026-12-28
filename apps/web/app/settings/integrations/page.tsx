'use client';
import { useEffect, useState } from 'react';
import { authenticatedFetch } from '../../../lib-api';
import WorkspaceSidebar from '../../../components/WorkspaceSidebar';
import RepositoryTable from '../../../components/RepositoryTable';
type Repo = {id:string;full_name:string;description:string|null;html_url:string;language:string|null;stars:number;forks:number};
type InstalledRepo = {id:number;full_name:string;html_url:string;description:string|null;language:string|null;stars:number;forks:number;default_branch:string};
export default function Integrations() {
  const [connected,setConnected]=useState(false),[login,setLogin]=useState(''),[repos,setRepos]=useState<Repo[]>([]);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [installedRepos,setInstalledRepos]=useState<InstalledRepo[]>([]),[selectedAppRepoIds,setSelectedAppRepoIds]=useState<number[]>([]),[appBusy,setAppBusy]=useState(false),[appError,setAppError]=useState('');
  async function request(path:string,method='GET') {
    const res=await authenticatedFetch(`/integrations/github${path}`,{method});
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
  async function loadInstalledRepos(){
    setAppBusy(true);setAppError('');
    try{
      const response=await authenticatedFetch('/connect/github/repositories');
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||'Unable to load GitHub App repositories.');
      setInstalledRepos(data.repositories||[]);setSelectedAppRepoIds([]);
    }catch(e){setAppError(e instanceof Error?e.message:'GitHub App connection failed.');}
    finally{setAppBusy(false);}
  }
  async function importSelectedRepositories(){
    if(selectedAppRepoIds.length===0)return;
    setAppBusy(true);setAppError('');setMessage('');
    try{
      const response=await authenticatedFetch('/connect/github/repositories',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({repository_ids:selectedAppRepoIds}),
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||'Repository import failed.');
      const repositoryList=await request('/repositories');
      setRepos(repositoryList);
      setMessage(`Imported ${data.imported} new repositories and updated ${data.updated} existing repositories.`);
      setSelectedAppRepoIds([]);
    }catch(e){setAppError(e instanceof Error?e.message:'Repository import failed.');}
    finally{setAppBusy(false);}
  }
  async function disconnect(){if(!window.confirm('Disconnect GitHub and remove imported repository metadata?'))return;setBusy(true);try{await request('/disconnect','DELETE');setConnected(false);setLogin('');setRepos([]);setMessage('GitHub disconnected.');}catch(e){setError(e instanceof Error?e.message:'Disconnect failed');}finally{setBusy(false);}}
  return <main className="shell workspace-shell"><WorkspaceSidebar active="integrations" /><section style={{maxWidth:1120,margin:'8px auto'}}><div className="eyebrow">WORKSPACE SETTINGS</div><h1 style={{fontFamily:'Space Grotesk',fontSize:42}}>GitHub integration</h1><p className="muted">Connect GitHub to import public repository metadata. CODEPULSE currently requests identity and public repository metadata permissions only.</p><div className="panel" style={{marginTop:28}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:16,flexWrap:'wrap'}}><div><strong>{connected?`Connected as @${login}`:'GitHub is not connected'}</strong><p className="muted">{connected?'Your public repository metadata can be synchronized.':'Authorize CODEPULSE using your GitHub account.'}</p></div>{connected?<div style={{display:'flex',gap:10}}><button className="btn" disabled={busy} onClick={sync}>{busy?'Working…':'Sync repositories'}</button><button className="btn ghost" disabled={busy} onClick={disconnect}>Disconnect</button></div>:<button className="btn" disabled={busy} onClick={connect}>{busy?'Connecting…':'Connect GitHub'}</button>}</div>{message&&<p style={{color:'#65e0c1'}}>{message}</p>}{error&&<p className="notice">{error}</p>}</div><div className="panel" style={{marginTop:20}}>
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:16,flexWrap:'wrap'}}>
    <div><strong>GitHub App via Vercel Connect</strong><p className="muted">Uses a short-lived, server-side installation token. This is separate from your personal GitHub OAuth connection.</p></div>
    <button className="btn" disabled={appBusy} onClick={loadInstalledRepos}>{appBusy?'Loading…':'Load app-installed repositories'}</button>
  </div>
  {appError&&<p className="notice">{appError}</p>}
  {installedRepos.length>0&&<>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap',marginTop:18}}>
      <p className="muted" style={{margin:0}}>{installedRepos.length} public repositories available · select up to 100 to import</p>
      <button className="btn" disabled={appBusy||selectedAppRepoIds.length===0} onClick={importSelectedRepositories}>{appBusy?'Importing…':`Import selected (${selectedAppRepoIds.length})`}</button>
    </div>
    <RepositoryTable
      repositories={installedRepos}
      selectedIds={selectedAppRepoIds}
      onSelectionChange={(ids) => setSelectedAppRepoIds(ids.filter((id): id is number => typeof id === 'number'))}
      selectionLimit={100}
      emptyMessage="No repositories match your filter."
    />nt';
import { useEffect, useState } from 'react';
import { authenticatedFetch } from '../../../lib-api';
import WorkspaceSidebar from '../../../components/WorkspaceSidebar';
import RepositoryTable from '../../../components/RepositoryTable';
type Repo = {id:string;full_name:string;description:string|null;html_url:string;language:string|null;stars:number;forks:number};
type InstalledRepo = {id:number;full_name:string;html_url:string;description:string|null;language:string|null;stars:number;forks:number;default_branch:string};
export default function Integrations() {
  const [connected,setConnected]=useState(false),[login,setLogin]=useState(''),[repos,setRepos]=useState<Repo[]>([]);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [installedRepos,setInstalledRepos]=useState<InstalledRepo[]>([]),[selectedAppRepoIds,setSelectedAppRepoIds]=useState<number[]>([]),[appBusy,setAppBusy]=useState(false),[appError,setAppError]=useState('');
  async function request(path:string,method='GET') {
    const res=await authenticatedFetch(`/integrations/github${path}`,{method});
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
  async function loadInstalledRepos(){
    setAppBusy(true);setAppError('');
    try{
      const response=await authenticatedFetch('/connect/github/repositories');
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||'Unable to load GitHub App repositories.');
      setInstalledRepos(data.repositories||[]);setSelectedAppRepoIds([]);
    }catch(e){setAppError(e instanceof Error?e.message:'GitHub App connection failed.');}
    finally{setAppBusy(false);}
  }
  async function importSelectedRepositories(){
    if(selectedAppRepoIds.length===0)return;
    setAppBusy(true);setAppError('');setMessage('');
    try{
      const response=await authenticatedFetch('/connect/github/repositories',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({repository_ids:selectedAppRepoIds}),
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||'Repository import failed.');
      const repositoryList=await request('/repositories');
      setRepos(repositoryList);
      setMessage(`Imported ${data.imported} new repositories and updated ${data.updated} existing repositories.`);
      setSelectedAppRepoIds([]);
    }catch(e){setAppError(e instanceof Error?e.message:'Repository import failed.');}
    finally{setAppBusy(false);}
  }
  async function disconnect(){if(!window.confirm('Disconnect GitHub and remove imported repository metadata?'))return;setBusy(true);try{await request('/disconnect','DELETE');setConnected(false);setLogin('');setRepos([]);setMessage('GitHub disconnected.');}catch(e){setError(e instanceof Error?e.message:'Disconnect failed');}finally{setBusy(false);}}
  return <main className="shell workspace-shell"><WorkspaceSidebar active="integrations" /><section style={{maxWidth:1120,margin:'8px auto'}}><div className="eyebrow">WORKSPACE SETTINGS</div><h1 style={{fontFamily:'Space Grotesk',fontSize:42}}>GitHub integration</h1><p className="muted">Connect GitHub to import public repository metadata. CODEPULSE currently requests identity and public repository metadata permissions only.</p><div className="panel" style={{marginTop:28}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:16,flexWrap:'wrap'}}><div><strong>{connected?`Connected as @${login}`:'GitHub is not connected'}</strong><p className="muted">{connected?'Your public repository metadata can be synchronized.':'Authorize CODEPULSE using your GitHub account.'}</p></div>{connected?<div style={{display:'flex',gap:10}}><button className="btn" disabled={busy} onClick={sync}>{busy?'Working…':'Sync repositories'}</button><button className="btn ghost" disabled={busy} onClick={disconnect}>Disconnect</button></div>:<button className="btn" disabled={busy} onClick={connect}>{busy?'Connecting…':'Connect GitHub'}</button>}</div>{message&&<p style={{color:'#65e0c1'}}>{message}</p>}{error&&<p className="notice">{error}</p>}</div><div className="panel" style={{marginTop:20}}>
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:16,flexWrap:'wrap'}}>
    <div><strong>GitHub App via Vercel Connect</strong><p className="muted">Uses a short-lived, server-side installation token. This is separate from your personal GitHub OAuth connection.</p></div>
    <button className="btn" disabled={appBusy} onClick={loadInstalledRepos}>{appBusy?'Loading…':'Load app-installed repositories'}</button>
  </div>
  {appError&&<p className="notice">{appError}</p>}
  {installedRepos.length>0&&<>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap',marginTop:18}}>
      <p className="muted" style={{margin:0}}>{installedRepos.length} public repositories available · select up to 100 to import</p>
      <button className="btn" disabled={appBusy||selectedAppRepoIds.length===0} onClick={importSelectedRepositories}>{appBusy?'Importing…':`Import selected (${selectedAppRepoIds.length})`}</button>
    </div>
    <div style={{display:'grid',gap:10,marginTop:12}}>
    {installedRepos.map(r=><article key={r.id} className="panel" style={{display:'flex',gap:12,alignItems:'flex-start'}}>
      <input aria-label={`Select ${r.full_name}`} type="checkbox" checked={selectedAppRepoIds.includes(r.id)} onChange={e=>setSelectedAppRepoIds(currentIds=>e.target.checked?(currentIds.length<100?[...currentIds,r.id]:currentIds):currentIds.filter(id=>id!==r.id))} style={{marginTop:5}} />
      <div style={{minWidth:0}}>
        <a href={r.html_url} target="_blank" rel="noreferrer"><strong>{r.full_name}</strong></a>
        <p className="muted">{r.description||'No description provided.'}</p>
        <small className="muted">{r.language||'—'} · Default branch: {r.default_branch} · ★ {r.stars} · Forks {r.forks}</small>
      </div>
    </article>)}
    </div>
  </>}
  {!appBusy&&!appError&&installedRepos.length===0&&<p className="muted" style={{marginBottom:0}}>No app-installed repositories loaded yet.</p>}
</div>
<h2 style={{fontFamily:'Space Grotesk',marginTop:36}}>Imported repositories ({repos.length})</h2>{repos.length===0?<div className="panel muted">No repositories imported yet. Connect GitHub and synchronize to see your public repositories here.</div>:<RepositoryTable repositories={repos} emptyMessage="No imported repositories match your filter." />}</section></main>;
}
