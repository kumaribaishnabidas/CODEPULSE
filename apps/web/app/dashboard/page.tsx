'use client';
import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';
type Repo = {id:string;full_name:string;html_url:string;language:string|null;stars:number;forks:number;description:string|null};
type Activity = {sha:string;message:string;author:string;url:string;date:string};
type WorkItem = {number:number;title:string;state:string;author:string;url:string;updated_at:string};
type Insights = {repository:Repo;period:{days:number;since:string};metrics:{commits_last_30_days:number;open_pull_requests:number;merged_pull_requests_last_30_days:number;open_issues:number};recent_commits:Activity[];recent_pull_requests:WorkItem[];recent_issues:WorkItem[];generated_at:string};
const panel:CSSProperties={background:'#101a2a',border:'1px solid #24334b',borderRadius:16,padding:20};
const small:React.CSSProperties={color:'#9ba9bf',fontSize:13};
function date(value:string){return new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});}
export default function Dashboard() {
  const [user,setUser]=useState<{full_name:string;email:string}|null>(null);
  const [repos,setRepos]=useState<Repo[]>([]);
  const [selected,setSelected]=useState('');
  const [insights,setInsights]=useState<Insights|null>(null);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [refreshing,setRefreshing]=useState(false);
  const token=()=>sessionStorage.getItem('cp_access');
  const api=useCallback(async(path:string)=>{
    const access=token();
    if(!access){window.location.href='/login';throw new Error('Sign in to continue.');}
    const response=await fetch(`${API}${path}`,{headers:{Authorization:`Bearer ${access}`}});
    const data=await response.json();
    if(!response.ok)throw new Error(data.detail||'Request failed');
    return data;
  },[]);
  const loadInsights=useCallback(async(id:string)=>{
    if(!id){setInsights(null);return;}
    setRefreshing(true);setError('');
    try{setInsights(await api(`/repositories/${id}/insights`));}
    catch(e){setInsights(null);setError(e instanceof Error?e.message:'Could not load repository insights.');}
    finally{setRefreshing(false);}
  },[api]);
  useEffect(()=>{
    let active=true;
    (async()=>{
      try{
        const [me,repositoryList]=await Promise.all([api('/auth/me'),api('/integrations/github/repositories')]);
        if(!active)return;
        setUser(me);setRepos(repositoryList);
        if(repositoryList.length){setSelected(repositoryList[0].id);await loadInsights(repositoryList[0].id);}
      }catch(e){if(active)setError(e instanceof Error?e.message:'Unable to load workspace.');}
      finally{if(active)setLoading(false);}
    })();
    return()=>{active=false;};
  },[api,loadInsights]);
  function signOut(){sessionStorage.clear();window.location.href='/login';}
  return <main className="shell">
    <nav className="nav"><a className="brand" href="/">CODE<span>PULSE</span></a><div style={{display:'flex',gap:10,alignItems:'center'}}><a className="btn ghost" href="/settings/integrations">Integrations</a><button className="btn ghost" onClick={signOut}>Sign out</button></div></nav>
    <section style={{padding:'58px 0 28px'}}><div className="eyebrow">DEVELOPER INTELLIGENCE</div><h1 style={{font:'700 42px Space Grotesk',letterSpacing:-1.5,margin:'12px 0'}}>{user? `Welcome back, ${user.full_name}`:'Your workspace'}</h1><p className="muted">Repository activity and engineering signals from your connected GitHub account.</p></section>
    {loading?<div className="panel">Loading your workspace…</div>:repos.length===0?<section className="panel"><h2>No repositories connected yet</h2><p className="muted">Connect GitHub and synchronize your public repositories. CODEPULSE will then calculate insights from the repository activity it can access.</p><a className="btn" href="/settings/integrations">Connect GitHub</a></section>:<>
      <section className="panel" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:16,flexWrap:'wrap'}}>
        <div><div className="eyebrow">ACTIVE REPOSITORY</div><div style={{font:'600 20px Space Grotesk',marginTop:8}}>{repos.find(r=>r.id===selected)?.full_name||'Select a repository'}</div><p style={small}>{repos.find(r=>r.id===selected)?.description||'Live repository signals'}</p></div>
        <div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}><select aria-label="Select repository" value={selected} onChange={e=>{setSelected(e.target.value);loadInsights(e.target.value);}} style={{background:'#0b1422',color:'#edf2ff',border:'1px solid #31415c',borderRadius:9,padding:12,maxWidth:280}}>{repos.map(r=><option value={r.id} key={r.id}>{r.full_name}</option>)}</select><button className="btn" disabled={refreshing} onClick={()=>loadInsights(selected)}>{refreshing?'Refreshing…':'Refresh insights'}</button></div>
      </section>
      {error&&<p className="notice" role="alert">{error}</p>}
      {insights&&<><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,margin:'24px 0 12px',flexWrap:'wrap'}}><h2 style={{font:'600 22px Space Grotesk'}}>Repository signals</h2><span style={small}>30-day window · refreshed {date(insights.generated_at)}</span></div>
        <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:14}}>
          {[['Commits · 30 days',insights.metrics.commits_last_30_days],['Open pull requests',insights.metrics.open_pull_requests],['Merged PRs · 30 days',insights.metrics.merged_pull_requests_last_30_days],['Open issues',insights.metrics.open_issues]].map(([label,value])=><article className="panel" key={label}><div style={small}>{label}</div><div style={{font:'700 34px Space Grotesk',marginTop:10}}>{value}</div></article>)}
        </section>
        <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(300px,1fr))',gap:16,marginTop:18}}>
          <article className="panel"><h3 style={{font:'600 18px Space Grotesk',marginTop:0}}>Recent commits</h3>{insights.recent_commits.length?insights.recent_commits.map(c=><div key={c.sha} style={{padding:'12px 0',borderTop:'1px solid #24334b'}}><a href={c.url} target="_blank" rel="noreferrer"><strong>{c.message||'Commit'}</strong></a><div style={small}>{c.sha} · {c.author} · {c.date?date(c.date):'Date unavailable'}</div></div>):<p style={small}>No commits returned by GitHub for this repository.</p>}</article>
          <article className="panel"><h3 style={{font:'600 18px Space Grotesk',marginTop:0}}>Pull requests</h3>{insights.recent_pull_requests.length?insights.recent_pull_requests.map(p=><div key={p.number} style={{padding:'12px 0',borderTop:'1px solid #24334b'}}><a href={p.url} target="_blank" rel="noreferrer"><strong>#{p.number} {p.title}</strong></a><div style={small}>{p.state} · {p.author||'Unknown'} · {date(p.updated_at)}</div></div>):<p style={small}>No pull requests returned by GitHub.</p>}</article>
          <article className="panel"><h3 style={{font:'600 18px Space Grotesk',marginTop:0}}>Open issues</h3>{insights.recent_issues.length?insights.recent_issues.map(i=><div key={i.number} style={{padding:'12px 0',borderTop:'1px solid #24334b'}}><a href={i.url} target="_blank" rel="noreferrer"><strong>#{i.number} {i.title}</strong></a><div style={small}>{i.author||'Unknown'} · {date(i.updated_at)}</div></div>):<p style={small}>No open issues returned by GitHub.</p>}</article>
        </section>
        <p style={{...small,marginTop:18}}>Metrics are queried live from GitHub. Commit, pull-request and issue counts reflect GitHub search results for the selected repository; recent activity lists are limited to the latest five records. CODEPULSE does not infer code quality or individual productivity from these counts.</p>
      </>}
    </>}
  </main>;
}
