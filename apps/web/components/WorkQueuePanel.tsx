'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { authenticatedFetch } from '../lib-api';
import { countUniqueWorkItems, filterWorkQueueGroups, summarizeUniqueWorkItems } from '../lib/work-queue-filter.mjs';
import { serializeCsv } from '../lib/snapshot-csv.mjs';
import { buildWorkQueueCsvRows } from '../lib/work-queue-csv.mjs';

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
type QueueKey = 'stale_pull_requests' | 'awaiting_review' | 'draft_pull_requests' | 'stale_issues' | 'unassigned_issues';
type WorkQueue = {
  summary: {
    stale_pull_requests: number;
    pull_requests_awaiting_requested_reviewers: number;
    draft_pull_requests: number;
    stale_issues: number;
    unassigned_issues: number;
  };
  queues: Record<QueueKey, QueueItem[]>;
  methodology: { notes: string[] };
  scope: { sample_may_be_truncated: boolean };
};
type QueueGroup = { key: QueueKey; title: string; count: number; items: QueueItem[] };
type QueueFilter = 'all' | 'stale' | 'review' | 'draft' | 'unassigned';

const panel: React.CSSProperties = {
  background: '#101a2a', border: '1px solid #24334b', borderRadius: 16, padding: 20,
};
const muted: React.CSSProperties = { color: '#9ba9bf', fontSize: 13 };
const selectStyle: React.CSSProperties = {
  background: '#0b1422', color: '#edf2ff', border: '1px solid #31415c',
  borderRadius: 9, padding: '10px 12px', minWidth: 170,
};

function downloadWorkQueueCsv(groups: QueueGroup[]) {
  const rows = buildWorkQueueCsvRows(groups);
  const blob = new Blob([serializeCsv(rows)], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'codepulse-repository-attention-queue.csv';
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function WorkQueuePanel({ repositoryId }: { repositoryId: string }) {
  const [data, setData] = useState<WorkQueue | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retryCount, setRetryCount] = useState(0);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<QueueFilter>('all');
  const loadedRepositoryId = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      if (loadedRepositoryId.current !== repositoryId) {
        setData(null);
        setQuery('');
        setCategory('all');
        loadedRepositoryId.current = repositoryId;
      }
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

  const groups: QueueGroup[] = data ? [
    { key: 'stale_pull_requests', title: 'Stale pull requests · 7+ days', count: data.summary.stale_pull_requests, items: data.queues.stale_pull_requests },
    { key: 'awaiting_review', title: 'Awaiting requested review', count: data.summary.pull_requests_awaiting_requested_reviewers, items: data.queues.awaiting_review },
    { key: 'stale_issues', title: 'Stale issues · 14+ days', count: data.summary.stale_issues, items: data.queues.stale_issues },
    { key: 'unassigned_issues', title: 'Unassigned issues', count: data.summary.unassigned_issues, items: data.queues.unassigned_issues },
    { key: 'draft_pull_requests', title: 'Draft pull requests', count: data.summary.draft_pull_requests, items: data.queues.draft_pull_requests },
  ] : [];

  const filteredGroups = useMemo(
    () => filterWorkQueueGroups(groups, query, category),
    [data, query, category],
  );
  const matchingEntries = filteredGroups.reduce((total, group) => total + group.items.length, 0);
  const uniqueFlaggedItems = summarizeUniqueWorkItems(groups);
  const uniqueFlaggedCount = countUniqueWorkItems(groups);

  return (
    <section style={{ ...panel, marginTop: 18 }} aria-busy={loading}>
      <div className="eyebrow">MAINTENANCE SIGNALS</div>
      <h2 style={{ font: '600 22px system-ui', margin: '8px 0' }}>Repository attention queue</h2>
      <p style={muted}>Find open work that may need triage, ownership or review.</p>
      {loading && !data ? <div className="dashboard-skeleton" role="status" aria-label="Loading repository attention queue"><div className="skeleton-heading"><i /><i /><i /></div><div className="skeleton-panels"><div className="skeleton-card skeleton-list"><i /><i /><i /><i /></div><div className="skeleton-card skeleton-list"><i /><i /><i /><i /></div><div className="skeleton-card skeleton-list"><i /><i /><i /><i /></div></div></div> :
        error && !data ? <div className="notice" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><span>{error}</span><button className="btn ghost" onClick={() => setRetryCount(value => value + 1)}>Retry queue</button></div> :
        data ? <>
          {loading && <p style={muted} role="status">Refreshing queue. Showing the last successful results until the update completes.</p>}
          {error && <div className="notice" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><span>{error} Showing the last successful results.</span><button className="btn ghost" onClick={() => setRetryCount(value => value + 1)}>Retry queue</button></div>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 10, marginTop: 16 }}>
            {[
              ['Stale PRs', data.summary.stale_pull_requests],
              ['Awaiting review', data.summary.pull_requests_awaiting_requested_reviewers],
              ['Draft PRs', data.summary.draft_pull_requests],
              ['Stale issues', data.summary.stale_issues],
              ['Unassigned issues', data.summary.unassigned_issues],
              ['Distinct PRs flagged', uniqueFlaggedItems.pull_requests],
              ['Distinct issues flagged', uniqueFlaggedItems.issues],
            ].map(([label, count]) => <div key={label} style={{ background: '#0b1422', borderRadius: 12, padding: 13 }}>
              <div style={muted}>{label}</div>
              <div style={{ font: '700 23px system-ui', marginTop: 7 }}>{count}</div>
            </div>)}
          </div>
          <p style={{ ...muted, margin: '10px 0 0' }}>{uniqueFlaggedCount} distinct items across all queues; items appearing in multiple queues are counted once within their type.</p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
            <button className="btn ghost" disabled={groups.every(group => group.items.length === 0)} onClick={() => downloadWorkQueueCsv(groups)}>Export attention queue CSV</button>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 20 }}>
            <label style={{ flex: '1 1 240px' }}>
              <span className="sr-only">Search queue items</span>
              <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search title, author, assignee, label or issue number…" aria-label="Search repository attention queue" style={{ width: '100%', boxSizing: 'border-box', background: '#0b1422', color: '#edf2ff', border: '1px solid #31415c', borderRadius: 9, padding: 11 }} />
            </label>
            <label>
              <span className="sr-only">Filter queue category</span>
              <select value={category} onChange={event => setCategory(event.target.value as QueueFilter)} aria-label="Filter queue category" style={selectStyle}>
                <option value="all">All attention queues</option>
                <option value="stale">Stale work</option>
                <option value="review">Awaiting review</option>
                <option value="draft">Draft pull requests</option>
                <option value="unassigned">Unassigned issues</option>
              </select>
            </label>
          </div>
          <p style={{ ...muted, margin: '10px 0 0' }}>{matchingEntries} matching queue entries. Queues may overlap when one item needs more than one kind of attention.</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 16, marginTop: 18 }}>
            {filteredGroups.map(group => <div key={group.key}>
              <h3 style={{ font: '600 15px system-ui', margin: '0 0 10px' }}>{group.title} <span style={muted}>({group.items.length}{query || category !== 'all' ? ` / ${group.count}` : ''})</span></h3>
              {group.items.length ? group.items.slice(0, 5).map(item => <div key={item.number} style={{ borderTop: '1px solid #24334b', padding: '10px 0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  {item.url ? <a href={item.url} target="_blank" rel="noreferrer" style={{ color: '#dbe6f7', fontSize: 13, fontWeight: 600 }}>#{item.number} {item.title}</a> : <span style={{ fontSize: 13 }}>#{item.number} {item.title}</span>}
                  {item.days_since_update !== null && <span style={{ ...muted, whiteSpace: 'nowrap' }}>{item.days_since_update}d</span>}
                </div>
                <div style={muted}>By {item.author || 'unknown'}{item.assignees.length ? ` · Assigned: ${item.assignees.join(', ')}` : ''}</div>
                {item.labels.length > 0 && <div style={muted}>Labels: {item.labels.join(', ')}</div>}
                {item.requested_reviewers?.length ? <div style={muted}>Requested: {item.requested_reviewers.join(', ')}</div> : null}
              </div>) : <p style={muted}>Nothing matches this filter in this queue.</p>}
            </div>)}
          </div>
          {matchingEntries === 0 && <p style={muted}>No queue entries match your search. Try another term or clear the filters.</p>}
          {(query || category !== 'all') && <button className="btn ghost" style={{ marginTop: 12 }} onClick={() => { setQuery(''); setCategory('all'); }}>Clear queue filters</button>}
          {data.scope.sample_may_be_truncated && <p style={{ color: '#ffbd69', fontSize: 12, marginTop: 12 }}>The queue is sampled to 50 open pull requests and 50 open issues, prioritizing least recently updated items.</p>}
          <details style={{ marginTop: 12, color: '#9ba9bf', fontSize: 12 }}>
            <summary style={{ cursor: 'pointer' }}>How these queues are calculated</summary>
            <ul>{data.methodology.notes.map(note => <li key={note} style={{ marginTop: 6 }}>{note}</li>)}</ul>
          </details>
        </> : null}
    </section>
  );
}
