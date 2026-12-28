'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import WorkspaceSidebar from '../../../components/WorkspaceSidebar';
import { authenticatedFetch } from '../../../lib-api';
import { filterAndSortActivityEvents } from '../../../lib/activity-timeline.mjs';
import { serializeActivityEventsCsv } from '../../../lib/activity-csv.mjs';

type Repository = { id: string; full_name: string };
type ActivityEvent = {
  id: string;
  type: 'commit' | 'issue' | 'pull_request' | 'analysis_snapshot';
  action: 'committed' | 'opened' | 'closed' | 'merged' | 'captured';
  title: string;
  actor: string;
  occurred_at: string;
  url: string | null;
  source: 'GitHub' | 'CODEPULSE';
  details?: {
    maintenance_signal_index?: number | null;
    files_analyzed?: number | null;
    total_lines?: number | null;
    sha?: string;
    message?: string;
    author?: string | null;
    commit_date?: string;
    number?: number;
    state?: 'open' | 'closed' | null;
    creator?: string;
    created_at?: string;
    closed_at?: string | null;
    merged_at?: string | null;
    title?: string;
  };
};
type ActivityResponse = {
  repository: string;
  generated_at: string;
  events: ActivityEvent[];
  scope: {
    window_days: number;
    commits_returned: number;
    commit_sample_capped: boolean;
    issues_returned: number;
    issue_sample_capped: boolean;
    pull_requests_returned: number;
    pull_request_sample_capped: boolean;
    snapshots_returned: number;
    events_returned: number;
    event_limit: number;
  };
  methodology: string[];
};

const panel: CSSProperties = { background: '#101a2a', border: '1px solid #24334b', borderRadius: 6, padding: 20 };
const muted: CSSProperties = { color: '#9ba9bf', fontSize: 13 };
const typeLabels: Record<ActivityEvent['type'], string> = {
  commit: 'Commit',
  issue: 'Issue',
  pull_request: 'Pull request',
  analysis_snapshot: 'Analysis snapshot',
};
const actionLabels: Record<ActivityEvent['action'], string> = { committed: 'Committed', opened: 'Opened', closed: 'Closed', merged: 'Merged', captured: 'Captured' };
const typeSymbols: Record<ActivityEvent['type'], string> = {
  commit: 'C',
  issue: 'I',
  pull_request: 'P',
  analysis_snapshot: 'A',
};

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium', timeStyle: 'short',
  }).format(date);
}

export default function ActivityTimelinePage() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selected, setSelected] = useState('');
  const [activity, setActivity] = useState<ActivityResponse | null>(null);
  const [filter, setFilter] = useState('all');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [windowDays, setWindowDays] = useState('90');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const activityRequestId = useRef(0);
  const [loadingRepos, setLoadingRepos] = useState(true);
  const [loadingActivity, setLoadingActivity] = useState(false);
  const [error, setError] = useState('');

  const request = useCallback(async (path: string) => {
    const response = await authenticatedFetch(path);
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || 'Request failed');
    return data;
  }, []);

  const loadActivity = useCallback(async (repositoryId: string) => {
    if (!repositoryId) return;
    const requestId = ++activityRequestId.current;
    setLoadingActivity(true);
    setError('');
    try {
      const result = await request('/repositories/' + encodeURIComponent(repositoryId) + '/activity');
      if (requestId !== activityRequestId.current) return;
      setActivity(result);
    } catch (cause) {
      if (requestId !== activityRequestId.current) return;
      setError(cause instanceof Error ? cause.message : 'Could not load repository activity.');
    } finally {
      if (requestId === activityRequestId.current) setLoadingActivity(false);
    }
  }, [request]);

  useEffect(() => {
    let active = true;
    request('/integrations/github/repositories')
      .then((items: Repository[]) => {
        if (!active) return;
        setRepositories(items);
        if (items.length) {
          setSelected(items[0].id);
          void loadActivity(items[0].id);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load repositories.');
      })
      .finally(() => { if (active) setLoadingRepos(false); });
    return () => { active = false; };
  }, [request, loadActivity]);

  const filteredEvents = useMemo(() => activity
    ? filterAndSortActivityEvents(activity.events, {
      type: filter,
      windowDays,
      generatedAt: activity.generated_at,
      order: sortOrder,
    }) as ActivityEvent[]
    : [], [activity, filter, sortOrder, windowDays]);
  const selectedEvent = filteredEvents.find(event => event.id === selectedEventId) ?? null;

  const exportFilteredEvents = () => {
    if (!activity || filteredEvents.length === 0) return;
    const csv = serializeActivityEventsCsv(filteredEvents);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const repositoryName = activity.repository.replace(/[^a-z0-9._-]+/gi, '-');
    link.href = url;
    link.download = `codepulse-${repositoryName}-activity-${activity.generated_at.slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const onRepositoryChange = (id: string) => {
    setSelected(id);
    setActivity(null);
    setSelectedEventId(null);
    void loadActivity(id);
  };

  return (
    <div className="workspace-shell">
      <WorkspaceSidebar active="activity" />
      <main className="workspace-main">
        <div className="workspace-topbar">
          <div>
            <p className="eyebrow">ENGINEERING HISTORY</p>
            <h1>Activity timeline</h1>
            <p className="muted">A chronological view of repository changes, collaboration records and saved source-analysis snapshots.</p>
          </div>
        </div>

        <section style={{ ...panel, marginTop: 24 }}>
          <div className="activity-controls">
            <label htmlFor="activity-repository">Repository</label>
            <select id="activity-repository" value={selected} disabled={loadingRepos || repositories.length === 0}
              onChange={event => onRepositoryChange(event.target.value)}>
              {repositories.map(repo => <option key={repo.id} value={repo.id}>{repo.full_name}</option>)}
            </select>
            <button className="btn ghost" type="button" disabled={!selected || loadingActivity}
              onClick={() => void loadActivity(selected)}>{loadingActivity ? 'Refreshing…' : 'Refresh timeline'}</button>
          </div>
          <p style={muted}>Latest 90 days · bounded GitHub activity and local CODEPULSE snapshots</p>
          {loadingRepos && <p role="status">Loading connected repositories…</p>}
          {!loadingRepos && repositories.length === 0 && <div className="notice" role="status">No repositories are connected. Connect GitHub and import a repository to build an activity timeline.</div>}
          {error && <div className="notice" role="alert">{error} <button className="btn ghost" type="button" onClick={() => void loadActivity(selected)}>Retry</button></div>}
        </section>

        {activity && <>
          <section className="activity-summary" aria-label="Activity sample coverage">
            <div><span>Commits sampled</span><strong>{activity.scope.commits_returned}</strong>{activity.scope.commit_sample_capped && <small>Sample cap reached</small>}</div>
            <div><span>Issues sampled</span><strong>{activity.scope.issues_returned}</strong>{activity.scope.issue_sample_capped && <small>Sample cap reached</small>}</div>
            <div><span>Pull requests sampled</span><strong>{activity.scope.pull_requests_returned}</strong>{activity.scope.pull_request_sample_capped && <small>Sample cap reached</small>}</div>
            <div><span>Analysis snapshots</span><strong>{activity.scope.snapshots_returned}</strong></div>
            <div><span>Timeline events</span><strong>{activity.scope.events_returned}/{activity.scope.event_limit}</strong></div>
          </section>

          <section style={{ ...panel, marginTop: 18 }}>
            <div className="activity-list-heading">
              <div><h2 style={{ margin: 0 }}>Recent events</h2><p style={muted}>{activity.repository} · generated {formatDate(activity.generated_at)}</p></div>
              <div className="activity-filter-group">
                <button className="btn ghost" type="button" onClick={exportFilteredEvents}
                  disabled={filteredEvents.length === 0 || loadingActivity}>
                  Export filtered CSV
                </button>
                <label className="activity-filter">Type
                  <select value={filter} onChange={event => setFilter(event.target.value)}>
                    <option value="all">All events</option>
                    <option value="commit">Commits</option>
                    <option value="pull_request">Pull requests</option>
                    <option value="issue">Issues</option>
                    <option value="analysis_snapshot">Analysis snapshots</option>
                  </select>
                </label>
                <label className="activity-filter">Period
                  <select value={windowDays} onChange={event => setWindowDays(event.target.value)}>
                    <option value="7">Last 7 days</option>
                    <option value="30">Last 30 days</option>
                    <option value="90">Last 90 days</option>
                  </select>
                </label>
                <label className="activity-filter">Order
                  <select value={sortOrder} onChange={event => setSortOrder(event.target.value as 'newest' | 'oldest')}>
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                  </select>
                </label>
              </div>
            </div>
            <p className="activity-results-count" role="status">{filteredEvents.length} events · {windowDays}-day window</p>
            {loadingActivity ? <p role="status">Loading timeline…</p> : filteredEvents.length === 0 ? (
              <div className="activity-empty" role="status">No events match this filter in the selected time window.</div>
            ) : (
              <ol className="activity-timeline">
                {filteredEvents.map(event => <li key={event.id} className="activity-event">
                  <span className={'activity-event-symbol activity-' + event.type} aria-hidden="true">{typeSymbols[event.type]}</span>
                  <div className="activity-event-content">
                    <div className="activity-event-meta"><span>{typeLabels[event.type]} · {actionLabels[event.action]}</span><time dateTime={event.occurred_at}>{formatDate(event.occurred_at)}</time></div>
                    <h3>
                      <button type="button" className="activity-event-select" aria-pressed={selectedEventId === event.id}
                        onClick={() => setSelectedEventId(current => current === event.id ? null : event.id)}>{event.title}</button>
                      {event.url && <a className="activity-source-link" href={event.url} target="_blank" rel="noreferrer">Open on GitHub</a>}
                    </h3>
                    <p>{event.source === 'CODEPULSE' ? 'Captured by CODEPULSE' : 'By ' + event.actor}</p>
                    {event.details && event.type === 'analysis_snapshot' && <div className="activity-snapshot-details">
                      <span>Maintenance signal index: {event.details.maintenance_signal_index ?? 'Not available'}</span>
                      {event.details.files_analyzed !== null && event.details.files_analyzed !== undefined && <span>Files analyzed: {event.details.files_analyzed}</span>}
                      {event.details.total_lines !== null && event.details.total_lines !== undefined && <span>Lines: {event.details.total_lines.toLocaleString()}</span>}
                    </div>}
                  </div>
                </li>)}
              </ol>
            )}
            {selectedEvent && <aside className="activity-detail-panel" aria-label="Selected event details">
              <div className="activity-detail-heading">
                <div><p className="eyebrow">EVENT DETAILS</p><h3>{selectedEvent.title}</h3></div>
                <button className="btn ghost" type="button" onClick={() => setSelectedEventId(null)}>Close</button>
              </div>
              <dl className="activity-detail-grid">
                <div><dt>Type</dt><dd>{typeLabels[selectedEvent.type]}</dd></div>
                <div><dt>Action</dt><dd>{actionLabels[selectedEvent.action]}</dd></div>
                <div><dt>Recorded</dt><dd>{formatDate(selectedEvent.occurred_at)}</dd></div>
                <div><dt>Actor</dt><dd>{selectedEvent.actor}</dd></div>
                {selectedEvent.details?.sha && <div><dt>Commit SHA</dt><dd><code>{selectedEvent.details.sha}</code></dd></div>}
                {selectedEvent.details?.number !== undefined && <div><dt>GitHub number</dt><dd>#{selectedEvent.details.number}</dd></div>}
                {selectedEvent.details?.state && <div><dt>Current state</dt><dd>{selectedEvent.details.state}</dd></div>}
                {selectedEvent.details?.creator && <div><dt>Opened by</dt><dd>{selectedEvent.details.creator}</dd></div>}
                {selectedEvent.details?.created_at && <div><dt>Opened</dt><dd>{formatDate(selectedEvent.details.created_at)}</dd></div>}
                {selectedEvent.details?.closed_at && <div><dt>Closed</dt><dd>{formatDate(selectedEvent.details.closed_at)}</dd></div>}
                {selectedEvent.details?.merged_at && <div><dt>Merged</dt><dd>{formatDate(selectedEvent.details.merged_at)}</dd></div>}
                {selectedEvent.details?.commit_date && <div><dt>Commit date</dt><dd>{formatDate(selectedEvent.details.commit_date)}</dd></div>}
                {selectedEvent.details?.author && <div><dt>Commit author</dt><dd>{selectedEvent.details.author}</dd></div>}
                {selectedEvent.details?.maintenance_signal_index !== undefined && <div><dt>Maintenance signal index</dt><dd>{selectedEvent.details.maintenance_signal_index ?? 'Not available'}</dd></div>}
                {selectedEvent.details?.files_analyzed !== undefined && <div><dt>Files analyzed</dt><dd>{selectedEvent.details.files_analyzed ?? 'Not available'}</dd></div>}
                {selectedEvent.details?.total_lines !== undefined && <div><dt>Total lines</dt><dd>{selectedEvent.details.total_lines?.toLocaleString() ?? 'Not available'}</dd></div>}
              </dl>
              {selectedEvent.details?.message && <div className="activity-detail-message"><h4>Commit message</h4><p>{selectedEvent.details.message}</p></div>}
              {selectedEvent.url && <a className="text-link" href={selectedEvent.url} target="_blank" rel="noreferrer">View original GitHub record</a>}
            </aside>}
          </section>

          <details className="activity-methodology" style={{ ...panel, marginTop: 18 }}>
            <summary>Timeline coverage and methodology</summary>
            <ul>{activity.methodology.map(note => <li key={note}>{note}</li>)}</ul>
          </details>
        </>}
      </main>
    </div>
  );
}
