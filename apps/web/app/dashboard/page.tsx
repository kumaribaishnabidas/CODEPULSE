'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { filterByFields } from '../../lib/activity-filter.mjs';
import { compareSnapshots, formatSnapshotDelta } from '../../lib/snapshot-diff.mjs';
import { filterSnapshotHistory } from '../../lib/snapshot-history.mjs';
import { serializeCsv } from '../../lib/snapshot-csv.mjs';
import type { CSSProperties } from 'react';
import ContributionPanel from '../../components/ContributionPanel';
import WorkQueuePanel from '../../components/WorkQueuePanel';
import WorkspaceSidebar from '../../components/WorkspaceSidebar';
import DashboardSkeleton from '../../components/DashboardSkeleton';
import { authenticatedFetch } from '../../lib-api';
import { clearAuthSession } from '../../lib/session-storage.mjs';

type Repo = {id:string;full_name:string;html_url:string;language:string|null;stars:number;forks:number;description:string|null};
type Activity = {sha:string;message:string;author:string;url:string;date:string};
type WorkItem = {number:number;title:string;state:string;author:string;url:string;updated_at:string};
type Insights = {repository:Repo;period:{days:number;since:string};metrics:{commits_last_30_days:number;open_pull_requests:number;merged_pull_requests_last_30_days:number;open_issues:number};weekly_commit_activity:Array<{week_start:string;week_end:string;commits:number}>;recent_commits:Activity[];recent_pull_requests:WorkItem[];recent_issues:WorkItem[];generated_at:string};
type Snapshot = {id:string;captured_at:string;metrics:Insights['metrics'];weekly_commit_activity:Insights['weekly_commit_activity']};
type QualitySnapshot = {id:string;captured_at:string;summary:Quality['summary'];maintenance_health:Quality['maintenance_health'];language_profiles:Quality['language_profiles']};
type Quality = {repository:string;branch:string;generated_at:string;scope:{files_analyzed:number;files_available:number;file_limit:number;coverage_percent:number|null;truncated:boolean};summary:{total_lines:number;long_files:number;todo_markers:number;functions:number;long_functions:number;python_files:number;python_functions:number;python_parse_errors:number;average_python_function_complexity:number|null;max_python_function_complexity:number};maintenance_health:{score:number|null;band:string;factors:Array<{key:string;label:string;observed:string|number|null;weight:number;penalty:number;threshold:string}>;recommendations:Array<{key:string;title:string;priority:'High'|'Review';action:string;caveat:string;penalty:number;affected_files:string[]}>;method:string};languages:Record<string,number>;language_profiles:Array<{language:string;files:number;total_lines:number;functions:number;long_functions:number;long_files:number;todo_markers:number}>;files:Array<{path:string;language:string;lines:number;todo_markers:number;long_file:boolean;functions:number;long_functions:number;max_function_lines:number;average_function_lines:number;average_function_complexity:number|null;max_function_complexity:number|null;parse_error:string|null}>;methodology:{limitations:string[]}};
const panel:CSSProperties={background:'#101a2a',border:'1px solid #24334b',borderRadius:16,padding:20};
const small:React.CSSProperties={color:'#9ba9bf',fontSize:13};
function date(value:string){return new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});}
function downloadSnapshotCsv(name:string, rows:unknown[][]){
  const csv=serializeCsv(rows);
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;link.download=`codepulse-${name}-snapshots.csv`;
  document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function Dashboard() {
  const [user,setUser]=useState<{full_name:string;email:string}|null>(null);
  const [repos,setRepos]=useState<Repo[]>([]);
  const [selected,setSelected]=useState('');
  const [insights,setInsights]=useState<Insights|null>(null);
  const [snapshots,setSnapshots]=useState<Snapshot[]>([]);
  const [snapshotRange,setSnapshotRange]=useState<'all'|'7'|'30'|'90'>('all');
  const [snapshotSort,setSnapshotSort]=useState<'newest'|'oldest'>('newest');
  const [snapshotError,setSnapshotError]=useState('');
  const [quality,setQuality]=useState<Quality|null>(null);
  const [qualitySnapshots,setQualitySnapshots]=useState<QualitySnapshot[]>([]);
  const [qualitySnapshotRange,setQualitySnapshotRange]=useState<'all'|'7'|'30'|'90'>('all');
  const [qualitySnapshotSort,setQualitySnapshotSort]=useState<'newest'|'oldest'>('newest');
  const [qualitySnapshotError,setQualitySnapshotError]=useState('');
  const [qualityError,setQualityError]=useState('');
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [refreshing,setRefreshing]=useState(false);
  const insightsRequest=useRef(0);
  const activeInsightsRepo=useRef('');
  const [activityQuery,setActivityQuery]=useState('');
  const filteredCommits = useMemo(() => filterByFields(insights?.recent_commits || [], activityQuery, item => [item.message, item.author, item.sha]), [insights, activityQuery]);
  const filteredPullRequests = useMemo(() => filterByFields(insights?.recent_pull_requests || [], activityQuery, item => [item.title, item.author, String(item.number), item.state]), [insights, activityQuery]);
  const filteredIssues = useMemo(() => filterByFields(insights?.recent_issues || [], activityQuery, item => [item.title, item.author, String(item.number)]), [insights, activityQuery]);
  const snapshotDeltas = useMemo(() => compareSnapshots(filterSnapshotHistory(snapshots, { rangeDays: snapshotRange === 'all' ? null : Number(snapshotRange), sort: 'newest' })), [snapshots, snapshotRange]);
  const visibleSnapshots = useMemo(() => filterSnapshotHistory(snapshots, { rangeDays: snapshotRange === 'all' ? null : Number(snapshotRange), sort: snapshotSort }), [snapshots, snapshotRange, snapshotSort]);
  const visibleQualitySnapshots = useMemo(() => filterSnapshotHistory(qualitySnapshots, { rangeDays: qualitySnapshotRange === 'all' ? null : Number(qualitySnapshotRange), sort: qualitySnapshotSort }), [qualitySnapshots, qualitySnapshotRange, qualitySnapshotSort]);
  const qualityComparisonSnapshots = useMemo(() => filterSnapshotHistory(qualitySnapshots, { rangeDays: qualitySnapshotRange === 'all' ? null : Number(qualitySnapshotRange), sort: 'newest' }), [qualitySnapshots, qualitySnapshotRange]);
  const api=useCallback(async(path:string)=>{
    const response=await authenticatedFetch(path);
    const data=await response.json();
    if(!response.ok)throw new Error(data.detail||'Request failed');
    return data;
  },[]);
  const loadInsights=useCallback(async(id:string)=>{
    const requestId=++insightsRequest.current;
    if(activeInsightsRepo.current!==id){
      activeInsightsRepo.current=id;
      setActivityQuery('');
      setInsights(null);setSnapshots([]);setSnapshotError('');setQuality(null);setQualityError('');setQualitySnapshots([]);setQualitySnapshotError('');
    }
    if(!id){setInsights(null);setSnapshots([]);setQuality(null);setQualitySnapshots([]);setRefreshing(false);return;}
    setRefreshing(true);setError('');setQualityError('');
    try{
      const result=await api('/repositories/'+id+'/insights');
      if(requestId!==insightsRequest.current)return;
      setInsights(result);
      try{
        const history=await api('/repositories/'+id+'/snapshots?limit=12');
        if(requestId===insightsRequest.current)setSnapshots(history.snapshots||[]);
        if(requestId===insightsRequest.current)setSnapshotError('');
      }catch(e){
        if(requestId===insightsRequest.current)setSnapshotError(e instanceof Error?e.message:'Snapshot history is unavailable.');
      }
      try{
        const qualityResult=await api('/repositories/'+id+'/code-quality');
        if(requestId===insightsRequest.current)setQuality(qualityResult);
        try{
          const qualityHistory=await api('/repositories/'+id+'/code-quality/snapshots?limit=12');
          if(requestId===insightsRequest.current)setQualitySnapshots(qualityHistory.snapshots||[]);
          if(requestId===insightsRequest.current)setQualitySnapshotError('');
        }catch(historyError){
          if(requestId===insightsRequest.current)setQualitySnapshotError(historyError instanceof Error?historyError.message:'Source-quality history is unavailable.');
        }
      }catch(e){
        if(requestId===insightsRequest.current)setQualityError(e instanceof Error?e.message:'Source analysis is temporarily unavailable.');
      }
    }catch(e){
      if(requestId===insightsRequest.current)setError(e instanceof Error?e.message:'Could not load repository insights. Existing results are preserved.');
    }finally{
      if(requestId===insightsRequest.current)setRefreshing(false);
    }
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
  async function signOut(){
    const refreshToken=sessionStorage.getItem('cp_refresh');
    try{
      if(refreshToken) await authenticatedFetch('/auth/logout',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({refresh_token:refreshToken}),
      });
    }catch{
      // Local sign-out still completes if the API is unavailable.
    }finally{
      clearAuthSession(sessionStorage);
      window.location.href='/login';
    }
  }
  return <main className="shell workspace-shell">\n    <WorkspaceSidebar active="dashboard" />
    <div className="workspace-page-actions"><button className="btn ghost" onClick={signOut}>Sign out</button></div>
    <section style={{padding:'58px 0 28px'}}><div className="eyebrow">DEVELOPER INTELLIGENCE</div><h1 style={{font:'700 42px system-ui',letterSpacing:-1.5,margin:'12px 0'}}>{user? `Welcome back, ${user.full_name}`:'Your workspace'}</h1><p className="muted">Repository activity and engineering signals from your connected GitHub account.</p></section>
    {loading?<DashboardSkeleton />:repos.length===0?<section className="panel"><div className="eyebrow">WORKSPACE SETUP</div><h2>No repositories connected yet</h2><p className="muted">Connect GitHub and import repositories to start exploring activity, collaboration and maintenance signals grounded in source data.</p>{error&&<div className="notice" role="alert">{error} <button className="btn ghost" onClick={()=>window.location.reload()}>Retry workspace</button></div>}<div style={{display:'flex',gap:10,flexWrap:'wrap'}}><a className="btn" href="/settings/integrations">Connect GitHub</a><a className="btn ghost" href="/login">Return to sign in</a></div></section>:<>
      <section className="panel" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:16,flexWrap:'wrap'}}>
        <div><div className="eyebrow">ACTIVE REPOSITORY</div><div style={{font:'600 20px system-ui',marginTop:8}}>{repos.find(r=>r.id===selected)?.full_name||'Select a repository'}</div><p style={small}>{repos.find(r=>r.id===selected)?.description||'Live repository signals'}</p></div>
        <div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}><select aria-label="Select repository" value={selected} onChange={e=>{setSelected(e.target.value);loadInsights(e.target.value);}} style={{background:'#0b1422',color:'#edf2ff',border:'1px solid #31415c',borderRadius:9,padding:12,maxWidth:280}}>{repos.map(r=><option value={r.id} key={r.id}>{r.full_name}</option>)}</select><button className="btn" disabled={refreshing} aria-busy={refreshing} onClick={()=>loadInsights(selected)}>{refreshing?'Refreshing…':'Refresh insights'}</button></div>
      </section>
      {error&&<div className="notice" role="alert" style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><span>{error}</span><button className="btn ghost" disabled={refreshing} onClick={()=>loadInsights(selected)}>Retry insights</button></div>}
      {insights&&<><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,margin:'24px 0 12px',flexWrap:'wrap'}}><h2 style={{font:'600 22px system-ui'}}>Repository signals</h2><span style={small}>30-day window · refreshed {date(insights.generated_at)}</span></div>
        <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:14}}>
          {[['Commits · 30 days',insights.metrics.commits_last_30_days],['Open pull requests',insights.metrics.open_pull_requests],['Merged PRs · 30 days',insights.metrics.merged_pull_requests_last_30_days],['Open issues',insights.metrics.open_issues]].map(([label,value])=><article className="panel" key={label}><div style={small}>{label}</div><div style={{font:'700 34px system-ui',marginTop:10}}>{value}</div></article>)}
        </section>
        <section className="panel" style={{marginTop:18}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:14,flexWrap:'wrap'}}>
            <div><div className="eyebrow">RECENT ACTIVITY TREND</div><h2 style={{font:'600 20px system-ui',margin:'8px 0'}}>Weekly commit activity</h2><p style={small}>Four consecutive seven-day buckets from GitHub commit search.</p></div>
            <span style={small}>{insights.weekly_commit_activity.reduce((sum,week)=>sum+week.commits,0)} commits across four weeks</span>
          </div>
          {insights.weekly_commit_activity.length===0?<p style={small}>GitHub returned no weekly activity buckets.</p>:<div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:12,alignItems:'end',marginTop:18}}>
            {insights.weekly_commit_activity.map(week=>{
              const max=Math.max(1,...insights.weekly_commit_activity.map(item=>item.commits));
              const height=Math.max(5,Math.round((week.commits/max)*112));
              return <div key={week.week_start} style={{minWidth:0,textAlign:'center'}}>
                <div style={{font:'600 13px system-ui',marginBottom:8}}>{week.commits}</div>
                <div title={week.commits+' commits'} style={{height:height+'px',background:'linear-gradient(180deg,#5c9dff,#3566c7)',borderRadius:'7px 7px 2px 2px',maxWidth:64,margin:'0 auto'}} />
                <div style={{...small,fontSize:11,marginTop:8}}>{date(week.week_start)}</div>
              </div>;
            })}
          </div>}
          <p style={{...small,marginTop:12}}>Buckets use committer dates and are independent weekly counts. This is repository activity, not a measure of individual productivity.</p>
        </section>
        <section className="panel" style={{marginTop:18}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}><div><div className="eyebrow">PERSISTED HISTORY</div>
          <h2 style={{font:'600 20px system-ui',margin:'8px 0'}}>Repository snapshots</h2></div><div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><label style={small}>Period <select aria-label="Filter snapshot history by period" value={snapshotRange} onChange={event=>setSnapshotRange(event.target.value as 'all'|'7'|'30'|'90')} style={{marginLeft:5,background:'#0b1422',color:'#edf2ff',border:'1px solid #31415c',borderRadius:8,padding:8}}><option value="all">All time</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></label><label style={small}>Order <select aria-label="Sort snapshot history" value={snapshotSort} onChange={event=>setSnapshotSort(event.target.value as 'newest'|'oldest')} style={{marginLeft:5,background:'#0b1422',color:'#edf2ff',border:'1px solid #31415c',borderRadius:8,padding:8}}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label><button className="btn ghost" disabled={visibleSnapshots.length===0} onClick={()=>downloadSnapshotCsv('repository-activity', [['Captured at','Commits · 30 days','Open pull requests','Merged PRs · 30 days','Open issues','Weekly commits'], ...visibleSnapshots.map(item=>[item.captured_at,item.metrics.commits_last_30_days,item.metrics.open_pull_requests,item.metrics.merged_pull_requests_last_30_days,item.metrics.open_issues,item.weekly_commit_activity.reduce((sum,week)=>sum+week.commits,0)])])}>Export filtered CSV</button></div></div>
          <p style={small}>Saved after successful refreshes. Compare actual recorded metrics over time; older snapshots are not backfilled.</p>
          {snapshotError?<p className="notice" role="alert">{snapshotError}</p>:snapshots.length===0?<p style={small}>No saved snapshots are available yet. Refresh insights to record the first snapshot.</p>:<>
            <p style={small}>Showing {visibleSnapshots.length} of {snapshots.length} snapshots. CSV export follows the active period and sort order.</p>
            {visibleSnapshots.length===0?<p style={small}>No repository snapshots fall within this period. Choose a wider period or refresh insights to record another snapshot.</p>:null}
            {visibleSnapshots.length===1?<p style={small}>One repository snapshot is visible. A second snapshot is needed to calculate changes.</p>:null}
            {snapshotDeltas&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:10,margin:'14px 0'}}>
              {[
                ['Commits · 30d',snapshotDeltas.commits_last_30_days],
                ['Open PRs',snapshotDeltas.open_pull_requests],
                ['Merged PRs · 30d',snapshotDeltas.merged_pull_requests_last_30_days],
                ['Open issues',snapshotDeltas.open_issues],
              ].map(([label,value])=><div key={label} style={{background:'#0b1422',border:'1px solid #24334b',borderRadius:10,padding:12}}>
                <div style={small}>Change since previous · {label}</div>
                <div style={{font:'600 20px system-ui',marginTop:6}}>{formatSnapshotDelta(Number(value))}</div>
              </div>)}
            </div>}
            <div style={{overflowX:'auto'}}>
            <table style={{width:'100%',borderCollapse:'collapse',minWidth:620,textAlign:'left'}}>
              <thead><tr>{['Captured','Commits · 30d','Open PRs','Merged PRs · 30d','Open issues','Weekly commits'].map(label=><th key={label} style={{padding:'10px 8px',borderBottom:'1px solid #31415c',fontSize:12,color:'#9ba9bf'}}>{label}</th>)}</tr></thead>
              <tbody>{visibleSnapshots.map(snapshot=><tr key={snapshot.id}>
                <td style={{padding:'12px 8px',borderBottom:'1px solid #24334b',whiteSpace:'nowrap'}}>{new Date(snapshot.captured_at).toLocaleString()}</td>
                <td style={{padding:'12px 8px',borderBottom:'1px solid #24334b'}}>{snapshot.metrics.commits_last_30_days}</td>
                <td style={{padding:'12px 8px',borderBottom:'1px solid #24334b'}}>{snapshot.metrics.open_pull_requests}</td>
                <td style={{padding:'12px 8px',borderBottom:'1px solid #24334b'}}>{snapshot.metrics.merged_pull_requests_last_30_days}</td>
                <td style={{padding:'12px 8px',borderBottom:'1px solid #24334b'}}>{snapshot.metrics.open_issues}</td>
                <td style={{padding:'12px 8px',borderBottom:'1px solid #24334b'}}>{snapshot.weekly_commit_activity.reduce((sum,week)=>sum+week.commits,0)}</td>
              </tr>)}</tbody>
            </table>
            </div>
          </>}
        </section>
        <section className="panel" style={{marginTop:18}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:14,flexWrap:'wrap'}}>
            <div><h2 style={{font:'600 20px system-ui',margin:'0 0 5px'}}>Recent repository activity</h2><p style={small}>Search commit messages, pull requests, issues and authors.</p></div>
            <label className="repository-search" style={{maxWidth:360,flex:'1 1 240px'}}>
              <span aria-hidden="true">⌕</span>
              <input type="search" value={activityQuery} onChange={event=>setActivityQuery(event.target.value)} placeholder="Filter recent activity…" aria-label="Filter recent repository activity" />
            </label>
          </div>
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:16,marginTop:12}}>
            <article><h3 style={{font:'600 16px system-ui',marginTop:0}}>Recent commits</h3>{filteredCommits.length?filteredCommits.map(c=><div key={c.sha} style={{padding:'12px 0',borderTop:'1px solid #24334b'}}><a href={c.url} target="_blank" rel="noreferrer"><strong>{c.message||'Commit'}</strong></a><div style={small}>{c.sha} · {c.author} · {c.date?date(c.date):'Date unavailable'}</div></div>):<p style={small}>{activityQuery?'No commits match this filter.':'No commits returned by GitHub.'}</p>}</article>
            <article><h3 style={{font:'600 16px system-ui',marginTop:0}}>Pull requests</h3>{filteredPullRequests.length?filteredPullRequests.map(p=><div key={p.number} style={{padding:'12px 0',borderTop:'1px solid #24334b'}}><a href={p.url} target="_blank" rel="noreferrer"><strong>#{p.number} {p.title}</strong></a><div style={small}>{p.state} · {p.author||'Unknown'} · {date(p.updated_at)}</div></div>):<p style={small}>{activityQuery?'No pull requests match this filter.':'No pull requests returned by GitHub.'}</p>}</article>
            <article><h3 style={{font:'600 16px system-ui',marginTop:0}}>Open issues</h3>{filteredIssues.length?filteredIssues.map(i=><div key={i.number} style={{padding:'12px 0',borderTop:'1px solid #24334b'}}><a href={i.url} target="_blank" rel="noreferrer"><strong>#{i.number} {i.title}</strong></a><div style={small}>{i.author||'Unknown'} · {date(i.updated_at)}</div></div>):<p style={small}>{activityQuery?'No issues match this filter.':'No open issues returned by GitHub.'}</p>}</article>
          </div>
          {activityQuery&&<button className="btn ghost" style={{marginTop:10}} onClick={()=>setActivityQuery('')}>Clear activity filter</button>}
        </section>
        <section className="panel" style={{marginTop:18}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:12,flexWrap:'wrap'}}>
            <div><div className="eyebrow">STATIC SOURCE INSPECTION</div><h2 style={{font:'600 22px system-ui',margin:'8px 0'}}>Code quality indicators</h2><p style={small}>Bounded inspection of source files on the repository default branch. No code is executed.</p></div>
            {quality&&<span style={small}>{quality.scope.files_analyzed} of {quality.scope.files_available} eligible files analyzed · {quality.scope.coverage_percent===null?'No eligible files':quality.scope.coverage_percent+'% sample coverage'}</span>}
          </div>
          {qualityError?<p className="notice" role="alert">{qualityError}</p>:!quality?<p className="muted">Source analysis is loading…</p>:<>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:14,marginTop:16}}>
              <div style={{background:'#0b1422',border:'1px solid #31415c',borderRadius:12,padding:16}}>
                <div style={small}>MAINTENANCE SIGNAL INDEX</div>
                <div style={{font:'700 42px system-ui',marginTop:8}}>{quality.maintenance_health.score===null?'—':quality.maintenance_health.score}<span style={{fontSize:16,color:'#9ba9bf'}}>{quality.maintenance_health.score===null?'':' / 100'}</span></div>
                <div style={{font:'600 14px system-ui',marginTop:4}}>{quality.maintenance_health.band}</div>
                <p style={{...small,marginTop:10}}>A deterministic heuristic from the inspected source sample, not an industry-standard grade or security rating.</p>
              </div>
              <div style={{background:'#0b1422',border:'1px solid #24334b',borderRadius:12,padding:16}}>
                <div style={{font:'600 15px system-ui',marginBottom:10}}>Score breakdown</div>
                {quality.maintenance_health.factors.length===0?<p style={small}>Not enough source data to calculate the index.</p>:quality.maintenance_health.factors.map(factor=><div key={factor.key} style={{padding:'8px 0',borderTop:'1px solid #24334b'}}>
                  <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><strong style={{fontSize:13}}>{factor.label}</strong><span style={small}>−{factor.penalty} / {factor.weight} points</span></div>
                  <div style={small}>Observed: {factor.observed===null?'Not available':factor.observed} · Full penalty threshold: {factor.threshold}</div>
                </div>)}
              </div>
            </div>
            <p style={{...small,marginTop:10}}>{quality.maintenance_health.method} Lower penalties indicate fewer measured maintenance signals. Factors without applicable data are excluded and remaining weights are normalized.</p>
            {quality.scope.truncated&&<p className="notice" role="status">This repository exceeds the {quality.scope.file_limit}-file analysis limit. The index reflects only the analyzed sample, not the complete repository. Narrow the scope or interpret the result with this coverage limitation.</p>}
            <div style={{marginTop:18}}>
              <h3 style={{font:'600 17px system-ui',margin:'0 0 10px'}}>Recommended maintenance actions</h3>
              {quality.maintenance_health.recommendations.length===0?<p style={small}>No follow-up actions were triggered by the measured indicators in this sample.</p>:quality.maintenance_health.recommendations.map(item=><article key={item.key} style={{padding:14,marginBottom:10,background:'#0b1422',border:'1px solid #24334b',borderRadius:10}}>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}>
                  <strong style={{fontSize:14}}>{item.title}</strong>
                  <span style={{fontSize:11,fontWeight:700,color:item.priority==='High'?'#ffbd69':'#9fc3ff'}}>{item.priority} priority · −{item.penalty} points</span>
                </div>
                <p style={{fontSize:13,lineHeight:1.6,margin:'8px 0 4px'}}>{item.action}</p>
                <p style={{...small,margin:0}}>Review note: {item.caveat}</p>
                {item.affected_files.length>0&&<div style={{...small,marginTop:8}}>Files: {item.affected_files.map(file=><code key={file} style={{display:'inline-block',margin:'3px 6px 0 0',padding:'3px 6px',background:'#17253a',borderRadius:5}}>{file}</code>)}</div>}
              </article>)}
            </div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:12,marginTop:16}}>
              {[
                ['Source lines',quality.summary.total_lines],
                ['Long files · over 500 lines',quality.summary.long_files],
                ['Long functions · over 50 lines',quality.summary.long_functions],
                ['TODO / FIXME / XXX',quality.summary.todo_markers],
                ['Avg. Python complexity',quality.summary.average_python_function_complexity],
                ['Python parse errors',quality.summary.python_parse_errors],
              ].map(([label,value])=><div key={label} style={{background:'#0b1422',borderRadius:12,padding:14}}><div style={small}>{label}</div><div style={{font:'700 25px system-ui',marginTop:8}}>{value===null?'—':value}</div></div>)}
            </div>
            <section style={{marginTop:22}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}><h3 style={{font:'600 17px system-ui',margin:'0 0 6px'}}>Source-quality history</h3><div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><label style={small}>Period <select aria-label="Filter source-quality history by period" value={qualitySnapshotRange} onChange={event=>setQualitySnapshotRange(event.target.value as 'all'|'7'|'30'|'90')} style={{marginLeft:5,background:'#0b1422',color:'#edf2ff',border:'1px solid #31415c',borderRadius:8,padding:8}}><option value="all">All time</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></label><label style={small}>Order <select aria-label="Sort source-quality history" value={qualitySnapshotSort} onChange={event=>setQualitySnapshotSort(event.target.value as 'newest'|'oldest')} style={{marginLeft:5,background:'#0b1422',color:'#edf2ff',border:'1px solid #31415c',borderRadius:8,padding:8}}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label><button className="btn ghost" disabled={visibleQualitySnapshots.length===0} onClick={()=>downloadSnapshotCsv('source-quality', [['Captured at','Maintenance index','Maintenance band','Source lines','Functions','Long functions','TODO markers','Python average complexity'], ...visibleQualitySnapshots.map(item=>[item.captured_at,item.maintenance_health.score,item.maintenance_health.band,item.summary.total_lines,item.summary.functions,item.summary.long_functions,item.summary.todo_markers,item.summary.average_python_function_complexity])])}>Export filtered CSV</button></div></div>
              <p style={small}>Changes between the two most recent successful source inspections. Historical records begin after this feature is deployed; earlier analyses are not reconstructed.</p>
              {qualitySnapshotError?<p className="notice" role="alert">{qualitySnapshotError}</p>:<><p style={small}>Showing {visibleQualitySnapshots.length} of {qualitySnapshots.length} snapshots. CSV export follows the active period and sort order.</p>{visibleQualitySnapshots.length<2?<p style={small}>{visibleQualitySnapshots.length===0?'No source-quality snapshots fall within this period. Choose a wider period or refresh the analysis.':'One source-quality snapshot is visible. A second snapshot is needed to calculate changes.'}</p>:(()=>{
                const latest=qualityComparisonSnapshots[0];
                const previous=qualityComparisonSnapshots[1];
                const metrics=[
                  ['Maintenance index',latest.maintenance_health.score,previous.maintenance_health.score],
                  ['Source lines',latest.summary.total_lines,previous.summary.total_lines],
                  ['Detected functions',latest.summary.functions,previous.summary.functions],
                  ['Long functions',latest.summary.long_functions,previous.summary.long_functions],
                  ['TODO markers',latest.summary.todo_markers,previous.summary.todo_markers],
                  ['Python avg. complexity',latest.summary.average_python_function_complexity,previous.summary.average_python_function_complexity],
                ];
                return <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:10,marginTop:12}}>
                  {metrics.map(([label,current,prior])=>{
                    const valid=typeof current==='number'&&typeof prior==='number';
                    const delta=valid?current-prior:null;
                    return <article key={String(label)} style={{background:'#0b1422',border:'1px solid #24334b',borderRadius:10,padding:12}}>
                      <div style={small}>{label}</div>
                      <div style={{font:'600 20px system-ui',marginTop:6}}>{current===null?'—':current}</div>
                      <div style={{...small,marginTop:4}}>Change: {delta===null?'Not comparable':delta===0?'No change':delta>0?'+'+Number(delta.toFixed(2)):Number(delta.toFixed(2))}</div>
                    </article>;
                  })}
                  <p style={{...small,gridColumn:'1 / -1'}}>Latest: {new Date(latest.captured_at).toLocaleString()} · Previous: {new Date(previous.captured_at).toLocaleString()}. A higher maintenance index is not necessarily proof of better runtime quality; it is a change in the same heuristic sample-based measure.</p>
                </div>;
              })()}
              {visibleQualitySnapshots.length>0&&<div style={{overflowX:'auto',marginTop:16}}>
                <table style={{width:'100%',borderCollapse:'collapse',minWidth:760,textAlign:'left'}}>
                  <thead><tr>{['Captured','Index','Band','Source lines','Functions','Long functions','TODO markers','Python avg. complexity'].map(label=><th key={label} style={{padding:'10px 8px',borderBottom:'1px solid #31415c',fontSize:12,color:'#9ba9bf',whiteSpace:'nowrap'}}>{label}</th>)}</tr></thead>
                  <tbody>{visibleQualitySnapshots.map(snapshot=><tr key={snapshot.id}>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b',whiteSpace:'nowrap'}}>{new Date(snapshot.captured_at).toLocaleString()}</td>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b'}}>{snapshot.maintenance_health.score===null?'—':snapshot.maintenance_health.score}</td>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b'}}>{snapshot.maintenance_health.band}</td>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b'}}>{snapshot.summary.total_lines.toLocaleString()}</td>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b'}}>{snapshot.summary.functions}</td>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b'}}>{snapshot.summary.long_functions}</td>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b'}}>{snapshot.summary.todo_markers}</td>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b'}}>{snapshot.summary.average_python_function_complexity===null?'—':snapshot.summary.average_python_function_complexity}</td>
                  </tr>)}</tbody>
                </table>
              </div>}
            </>}
            </section>
            <section style={{marginTop:22}}>
              <h3 style={{font:'600 17px system-ui',margin:'0 0 6px'}}>Language footprint</h3>
              <p style={small}>Repository-wide totals grouped by detected source language in the inspected sample. Counts are descriptive, not quality rankings.</p>
              {quality.language_profiles.length===0?<p style={small}>No language-level source metrics are available.</p>:<div style={{overflowX:'auto',marginTop:10}}>
                <table style={{width:'100%',borderCollapse:'collapse',minWidth:650,textAlign:'left'}}>
                  <thead><tr>{['Language','Files','Source lines','Functions','Long functions','Long files','TODO markers'].map(label=><th key={label} style={{padding:'10px 8px',borderBottom:'1px solid #31415c',fontSize:12,color:'#9ba9bf'}}>{label}</th>)}</tr></thead>
                  <tbody>{quality.language_profiles.map(profile=><tr key={profile.language}>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b'}}><strong>{profile.language.toUpperCase()}</strong></td>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b'}}>{profile.files}</td>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b'}}>{profile.total_lines.toLocaleString()}</td>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b'}}>{profile.functions}</td>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b'}}>{profile.long_functions}</td>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b'}}>{profile.long_files}</td>
                    <td style={{padding:'11px 8px',borderBottom:'1px solid #24334b'}}>{profile.todo_markers}</td>
                  </tr>)}</tbody>
                </table>
              </div>}
            </section>
            <h3 style={{font:'600 17px system-ui',marginTop:24}}>Files needing a closer look</h3>
            {quality.files.filter(file=>file.long_file||file.long_functions>0||file.todo_markers>0||file.parse_error).sort((a,b)=>((b.long_file?1:0)+(b.long_functions*2)+b.todo_markers)-((a.long_file?1:0)+(a.long_functions*2)+a.todo_markers)).slice(0,8).map(file=><div key={file.path} style={{padding:'10px 0',borderTop:'1px solid #24334b',display:'flex',justifyContent:'space-between',gap:14,flexWrap:'wrap'}}><code>{file.path}</code><span style={small}>{file.lines} lines · {file.functions} functions · avg {file.average_function_lines} / max {file.max_function_lines} lines per function{file.language==='py'&&file.average_function_complexity!==null?` · avg complexity ${file.average_function_complexity} / max ${file.max_function_complexity}`:''} · {file.long_functions} long functions · {file.todo_markers} TODOs{file.parse_error?' · parse error':''}</span></div>)}
            {quality.scope.truncated&&<p style={{color:'#ffbd69',fontSize:13}}>Analysis limit reached: only the first {quality.scope.file_limit} eligible files were inspected.</p>}
            <p style={{...small,marginTop:14}}>Python complexity uses AST decision-point counts. JavaScript/TypeScript function lengths are approximate. These indicators are not a security audit, full linter, or definitive maintainability score.</p>
          </>}
        </section>
        <ContributionPanel repositoryId={selected} />
        <WorkQueuePanel repositoryId={selected} />
        <p style={{...small,marginTop:18}}>Repository activity is fetched live from GitHub. CODEPULSE does not infer individual developer productivity from commit counts.</p>
      </>}
    </>}
  </main>;
}
