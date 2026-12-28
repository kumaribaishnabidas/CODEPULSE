'use client';

import { useEffect, useRef, useState } from 'react';
import { authenticatedFetch } from '../../../lib-api';
import WorkspaceSidebar from '../../../components/WorkspaceSidebar';
import RepositoryTable from '../../../components/RepositoryTable';

type Repo = {id:string;full_name:string;description:string|null;html_url:string;language:string|null;stars:number;forks:number};
type GitHubStatus = {connected:boolean;login?:string|null;last_synced_at?:string|null;last_attempted_at?:string|null;last_sync_error?:string|null};
type InstalledRepo = {id:number;full_name:string;html_url:string;description:string|null;language:string|null;stars:number;forks:number;default_branch:string};

export default function Integrations() {
  const [connected,setConnected]=useState(false),[login,setLogin]=useState(''),[repos,setRepos]=useState<Repo[]>([]),[lastSyncedAt,setLastSyncedAt]=useState<string|null>(null),[lastAttemptedAt,setLastAttemptedAt]=useState<string|null>(null),[lastSyncError,setLastSyncError]=useState<string|null>(null);
  const [loading,setLoading]=useState(true);
  const loadRequest=useRef(0);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [installedRepos,setInstalledRepos]=useState<InstalledRepo[]>([]),[selectedAppRepoIds,setSelectedAppRepoIds]=useState<number[]>([]),[appBusy,setAppBusy]=useState(false),[appError,setAppError]=useState('');

  async function request(path:string,method='GET') {
    const res=await authenticatedFetch(`/integrations/github${path}`,{method});
    const data=res.status===204?null:await res.json();
    if(!res.ok)throw new Error(data?.detail||'Request failed');
    return data;
  }
  async function load() {
    const requestId=++loadRequest.current;
    setLoading(true);
    setError('');
    try {
      const [status,repositoryList]=await Promise.all([request('/status'),request('/repositories')]);
      if(requestId!==loadRequest.current)return false;
      setConnected(Boolean(status.connected));
      setLogin(status.login||'');
      setLastSyncedAt(status.last_synced_at||null);
      setLastAttemptedAt(status.last_attempted_at||null);
      setLastSyncError(status.last_sync_error||null);
      setRepos(repositoryList);
      return true;
    } catch(e) {
      if(requestId===loadRequest.current)setError(e instanceof Error?e.message:'Unable to load GitHub integration settings.');
      return false;
    } finally {
      if(requestId===loadRequest.current)setLoading(false);
    }
  }
  useEffect(()=>{
    void load();
    if(new URLSearchParams(window.location.search).get('github')==='connected')setMessage('GitHub account connected successfully.');
    return()=>{loadRequest.current+=1;};
  },[]);
  async function connect(){setBusy(true);setError('');try{const d=await request('/connect');window.location.href=d.authorization_url;}catch(e){setError(e instanceof Error?e.message:'Could not start GitHub connection');setBusy(false);}}
  async function sync(){setBusy(true);setError('');try{const d=await request('/repositories/sync','POST');const refreshed=await load();setMessage(refreshed?`Sync complete: ${d.created} created, ${d.updated} updated, ${d.unchanged} unchanged (${d.synced} total).`:`Sync completed: ${d.created} created, ${d.updated} updated, ${d.unchanged} unchanged, but the displayed list could not be refreshed.`);}catch(e){setError(e instanceof Error?e.message:'Synchronization failed');}finally{setBusy(false);}}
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
      setMessage(`Imported ${data.imported} new repositories and updated ${data.updated} existing repositories.`);
      setSelectedAppRepoIds([]);
      try {
        setRepos(await request('/repositories'));
      } catch {
        setAppError('Repositories were imported successfully, but the displayed list could not be refreshed. Reload the integration page to see the latest list.');
      }
    }catch(e){setAppError(e instanceof Error?e.message:'Repository import failed.');}
    finally{setAppBusy(false);}
  }
  async function disconnect(){
    if(!window.confirm('Disconnect GitHub and remove imported repository metadata?'))return;
    setBusy(true);
    try{await request('/disconnect','DELETE');setConnected(false);setLogin('');setRepos([]);setLastSyncedAt(null);setMessage('GitHub disconnected.');}
    catch(e){setError(e instanceof Error?e.message:'Disconnect failed');}
    finally{setBusy(false);}
  }

  return <main className="shell workspace-shell">
    <WorkspaceSidebar active="integrations" />
    <section style={{maxWidth:1120,margin:'8px auto'}}>
      <div className="eyebrow">WORKSPACE SETTINGS</div>
      <h1 style={{fontFamily:'system-ui',fontSize:42}}>GitHub integration</h1>
      <p className="muted">Connect GitHub to import public repository metadata. CODEPULSE currently requests identity and public repository metadata permissions only.</p>
      <div className="panel" style={{marginTop:28}} aria-busy={loading}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:16,flexWrap:'wrap'}}>
          <div><strong>{loading?'Checking GitHub connection…':connected?`Connected as @${login}`:'GitHub is not connected'}</strong><p className="muted">{loading?'Loading your GitHub account and imported repositories.':connected?(lastSyncedAt?`Last successful sync: ${new Date(lastSyncedAt).toLocaleString()}`:'No successful repository sync yet.'):'Authorize CODEPULSE using your GitHub account.'}{!loading&&connected&&lastAttemptedAt&&<span> · Last attempt: {new Date(lastAttemptedAt).toLocaleString()}</span>}</p></div>
          {connected?<div style={{display:'flex',gap:10}}><button className="btn" disabled={busy||loading} onClick={sync}>{busy?'Working…':'Sync repositories'}</button><button className="btn ghost" disabled={busy||loading} onClick={disconnect}>Disconnect</button></div>:<button className="btn" disabled={busy||loading} onClick={connect}>{busy?'Connecting…':'Connect GitHub'}</button>}
        </div>
        {message&&<p style={{color:'#65e0c1'}} role="status">{message}</p>}
        {!loading&&connected&&lastSyncError&&<div className="notice" role="alert"><strong>Last synchronization failed</strong><p>{lastSyncError}</p><p className="muted">Your last successful synchronization timestamp is preserved. Retry when the GitHub API or connection is available.</p></div>}
        {error&&<div className="notice" role="alert"><p>{error}</p><button className="btn ghost" disabled={loading} onClick={()=>void load()}>Retry connection status</button></div>}
      </div>

      <div className="panel" style={{marginTop:20}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:16,flexWrap:'wrap'}}>
          <div><strong>GitHub App via Vercel Connect</strong><p className="muted">Uses a short-lived, server-side installation token. This is separate from your personal GitHub OAuth connection.</p></div>
          <button className="btn" disabled={appBusy} onClick={loadInstalledRepos}>{appBusy?'Loading…':'Load app-installed repositories'}</button>
        </div>
        {appError&&<p className="notice" role="alert">{appError}</p>}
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
          />
        </>}
        {!appBusy&&!appError&&installedRepos.length===0&&<p className="muted" style={{marginBottom:0}}>No app-installed repositories loaded yet.</p>}
      </div>

      <h2 style={{fontFamily:'system-ui',marginTop:36}}>Imported repositories ({repos.length})</h2>
      {loading?<div className="panel muted" role="status">Loading imported repositories…</div>:repos.length===0?<div className="panel muted">No repositories imported yet. Connect GitHub and synchronize to see your public repositories here.</div>:<RepositoryTable repositories={repos} emptyMessage="No imported repositories match your filter." />}
    </section>
  </main>;
}
