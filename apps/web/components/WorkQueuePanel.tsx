'use client';

import { useEffect, useState } from 'react';
import { authenticatedFetch } from '../lib-api';
type QueueItem = {
  number: number;
  title: string;
  author: string | null;
  assignees: string[];
  labels: string[];
  days_since_update: number | null;
  url: string | null;
  requested_reviewers?: string[];
};
type WorkQueue = {
  summary: {
    stale_pull_requests: number;
    pull_requests_awaiting_requested_reviewers: number;
    draft_pull_requests: number;
    stale_issues: number;
    unassigned_issues: number;
  };
  queues: {
    stale_pull_requests: QueueItem[];
    awaiting_review: QueueItem[];
    draft_pull_requests: QueueItem[];
    stale_issues: QueueItem[];
    unassigned_issues: QueueItem[];
  };
  methodology: { notes: string[] };
  scope: { sample_may_be_truncated: boolean };
};

const panel: React.CSSProperties = {
  background: '#101a2a', border: '1px solid #24334b', borderRadius: 16, padding: 20,
};
const muted: React.CSSProperties = { color: '#9ba9bf', fontSize: 13 };

export default function WorkQueuePanel({ repositoryId }: { repositoryId: string }) {
  const [data, setData] = useState<WorkQueue | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      setData(null);
      try {
        const response = await authenticatedFetch(`/repositories/${repositoryId}/work-queue`);
        const result = await response.json();
        if (!response.ok) throw new Error(result.detail || 'The repository work queue is unavailable.');
        if (active) setData(result);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Could not load the work queue.');
      } finally {
        if (active) setLoading(false);
      }
    }
    if (repositoryId) void load();
    return () => { active = false; };
  }, [repositoryId, retryCount]);

  const groups: Array<{ key: keyof WorkQueue['queues']; title: string; count: number }> = data ? [
    { key: 'stale_pull_requests', title: 'Stale pull requests · 7+ days', count: data.summary.stale_pull_requests },
    { key: 'awaiting_review', title: 'Awaiting requested review', count: data.summary.pull_requests_awaiting_requested_reviewers },
    { key: 'stale_issues', title: 'Stale issues · 14+ days', count: data.summary.stale_issues },
    { key: 'unassigned_issues', title: 'Unassigned issues', count: data.summary.unassigned_issues },
    { key: 'draft_pull_requests', title: 'Draft pull requests', count: data.summary.draft_pull_requests },
  ] : [];

  return (
    <section style={{ ...panel, marginTop: 18 }}>
      <div className="eyebrow">MAINTENANCE SIGNALS</div>
      <h2 style={{ font: '600 22px Space Grotesk', margin: '8px 0' }}>Repository attention queue</h2>
      <p style={muted}>Find open work that may need triage, ownership or review.</p>
      {loading ? <p style={muted}>Loading open pull requests and issues…</p> :
        error ? <div className="notice" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><span>{error}</span><button className="btn ghost" onClick={() => setRetryCount(value => value + 1)}>Retry queue</button></div> :
        data ? <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 10, marginTop: 16 }}>
            {[
              ['Stale PRs', data.summary.stale_pull_requests],
              ['Awaiting review', data.summary.pull_requests_awaiting_requested_reviewers],
              ['Stale issues', data.summary.stale_issues],
              ['Unassigned issues', data.summary.unassigned_issues],
            ].map(([label, count]) => <div key={label} style={{ background: '#0b1422', borderRadius: 12, padding: 13 }}>
              <div style={muted}>{label}</div>
              <div style={{ font: '700 23px Space Grotesk', marginTop: 7 }}>{count}</div>
            </div>)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 16, marginTop: 22 }}>
            {groups.map(group => {
              const items = data.queues[group.key];
              return <div key={group.key}>
                <h3 style={{ font: '600 15px Space Grotesk', margin: '0 0 10px' }}>{group.title} <span style={muted}>({group.count})</span></h3>
                {items.length ? items.slice(0, 5).map(item => <div key={item.number} style={{ borderTop: '1px solid #24334b', padding: '10px 0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    {item.url ? <a href={item.url} target="_blank" rel="noreferrer" style={{ color: '#dbe6f7', fontSize: 13, fontWeight: 600 }}>#{item.number} {item.title}</a> : <span style={{ fontSize: 13 }}>#{item.number} {item.title}</span>}
                    {item.days_since_update !== null && <span style={{ ...muted, whiteSpace: 'nowrap' }}>{item.days_since_update}d</span>}
                  </div>
                  <div style={muted}>By {item.author || 'unknown'}{item.assignees.length ? ` · Assigned: ${item.assignees.join(', ')}` : ''}</div>
                  {item.requested_reviewers?.length ? <div style={muted}>Requested: {item.requested_reviewers.join(', ')}</div> : null}
                </div>) : <p style={muted}>Nothing in this queue.</p>}
              </div>;
            })}
          </div>
          {data.scope.sample_may_be_truncated && <p style={{ color: '#ffbd69', fontSize: 12, marginTop: 12 }}>The queue is sampled to 50 open pull requests and 50 open issues, prioritizing least recently updated items.</p>}
          <details style={{ marginTop: 12, color: '#9ba9bf', fontSize: 12 }}>
            <summary style={{ cursor: 'pointer' }}>How these queues are calculated</summary>
            <ul>{data.methodology.notes.map(note => <li key={note} style={{ marginTop: 6 }}>{note}</li>)}</ul>
          </details>
        </> : null}
    </section>
  );
}
