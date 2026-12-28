'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import WorkspaceSidebar from '../../../components/WorkspaceSidebar';
import { authenticatedFetch } from '../../../lib-api';
import { serializeCsv } from '../../../lib/snapshot-csv.mjs';

type Repository = { id: string; full_name: string; html_url: string; language: string | null };
type QualitySnapshot = { id: string; captured_at: string; summary: Record<string, number | null>; maintenance_health: Record<string, number | string | null | undefined>; language_profiles: unknown[] };
type SnapshotHistory = { repository_id: string; snapshots: QualitySnapshot[] };
type Quality = {
  repository: string;
  branch: string;
  generated_at: string;
  scope: { files_analyzed: number; files_available: number; coverage_percent: number | null; truncated: boolean };
  summary: {
    total_lines: number; long_files: number; todo_markers: number; functions: number;
    long_functions: number; python_files: number; python_functions: number;
    python_parse_errors: number; average_python_function_complexity: number | null;
    max_python_function_complexity: number;
  };
  maintenance_health: { score: number | null; band: string; method: string };
  languages: Record<string, number>;
  methodology: { limitations: string[] };
};

const panel: CSSProperties = { background: '#101a2a', border: '1px solid #24334b', borderRadius: 6, padding: 20 };
const muted: CSSProperties = { color: '#9ba9bf', fontSize: 13 };
const metricNames: Array<{ key: keyof Quality['summary']; label: string }> = [
  { key: 'total_lines', label: 'Lines of code' },
  { key: 'functions', label: 'Functions detected' },
  { key: 'long_functions', label: 'Long functions' },
  { key: 'long_files', label: 'Long files' },
  { key: 'todo_markers', label: 'TODO / FIXME markers' },
  { key: 'python_parse_errors', label: 'Python parse errors' },
  { key: 'max_python_function_complexity', label: 'Maximum Python complexity' },
];

function snapshotDelta(snapshots: QualitySnapshot[], key: string, group: 'summary' | 'maintenance_health' = 'summary') {
  if (snapshots.length < 2) return null;
  const latest = group === 'summary' ? snapshots[0]?.summary[key] : snapshots[0]?.maintenance_health[key];
  const previous = group === 'summary' ? snapshots[1]?.summary[key] : snapshots[1]?.maintenance_health[key];
  if (typeof latest !== 'number' || typeof previous !== 'number') return null;
  return Number((latest - previous).toFixed(2));
}

function display(value: number | null | undefined) {
  return value === null || value === undefined ? 'Not available' : value.toLocaleString();
}

function exportComparison(left: Quality, right: Quality) {
  const rows: unknown[][] = [
    ['Metric', left.repository, right.repository, 'Difference (left - right)'],
    ['Maintenance signal index', left.maintenance_health.score, right.maintenance_health.score,
      left.maintenance_health.score !== null && right.maintenance_health.score !== null ? Number((left.maintenance_health.score - right.maintenance_health.score).toFixed(2)) : 'Not available'],
    ['Files analyzed', left.scope.files_analyzed, right.scope.files_analyzed, left.scope.files_analyzed - right.scope.files_analyzed],
    ['Sample coverage (%)', left.scope.coverage_percent, right.scope.coverage_percent,
      left.scope.coverage_percent !== null && right.scope.coverage_percent !== null ? Number((left.scope.coverage_percent - right.scope.coverage_percent).toFixed(1)) : 'Not available'],
    ...metricNames.map(metric => [metric.label, left.summary[metric.key], right.summary[metric.key],
      Number(left.summary[metric.key]) - Number(right.summary[metric.key])]),
  ];
  const blob = new Blob([serializeCsv(rows)], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'codepulse-repository-comparison.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function RepositoryComparisonPage() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [leftId, setLeftId] = useState('');
  const [rightId, setRightId] = useState('');
  const [left, setLeft] = useState<Quality | null>(null);
  const [right, setRight] = useState<Quality | null>(null);
  const [leftHistory, setLeftHistory] = useState<QualitySnapshot[]>([]);
  const [rightHistory, setRightHistory] = useState<QualitySnapshot[]>([]);
  const [historyWarning, setHistoryWarning] = useState('');
  const [loadingRepos, setLoadingRepos] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState('');
  const [hasCompared, setHasCompared] = useState(false);

  const request = useCallback(async (path: string) => {
    const response = await authenticatedFetch(path);
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || 'Request failed');
    return data;
  }, []);

  useEffect(() => {
    let active = true;
    request('/integrations/github/repositories')
      .then((items: Repository[]) => {
        if (!active) return;
        setRepositories(items);
        if (items.length > 0) setLeftId(items[0].id);
        if (items.length > 1) setRightId(items[1].id);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load repositories.');
      })
      .finally(() => { if (active) setLoadingRepos(false); });
    return () => { active = false; };
  }, [request]);

  const canCompare = Boolean(leftId && rightId && leftId !== rightId && repositories.length >= 2);
  const compare = async () => {
    if (!canCompare) return;
    setComparing(true);
    setError('');
    setHasCompared(false);
    try {
      const [a, b] = await Promise.all([
        request('/repositories/' + encodeURIComponent(leftId) + '/code-quality'),
        request('/repositories/' + encodeURIComponent(rightId) + '/code-quality'),
      ]);
      setLeft(a);
      setRight(b);
      const histories = await Promise.allSettled([
        request('/repositories/' + encodeURIComponent(leftId) + '/code-quality/snapshots?limit=2'),
        request('/repositories/' + encodeURIComponent(rightId) + '/code-quality/snapshots?limit=2'),
      ]);
      const leftResult = histories[0].status === 'fulfilled' ? (histories[0].value as SnapshotHistory).snapshots : [];
      const rightResult = histories[1].status === 'fulfilled' ? (histories[1].value as SnapshotHistory).snapshots : [];
      setLeftHistory(leftResult);
      setRightHistory(rightResult);
      setHistoryWarning(histories.some(item => item.status === 'rejected') ? 'Current comparison succeeded, but historical snapshots could not be loaded for one or both repositories.' : '');
      setHasCompared(true);
    } catch (cause) {
      setLeft(null);
      setRight(null);
      setLeftHistory([]);
      setRightHistory([]);
      setError(cause instanceof Error ? cause.message : 'Repository comparison failed.');
    } finally {
      setComparing(false);
    }
  };

  const rows = useMemo(() => left && right ? [
    { label: 'Maintenance signal index', a: left.maintenance_health.score, b: right.maintenance_health.score, note: 'Heuristic indicator; higher is better within the stated methodology.' },
    { label: 'Analyzed files', a: left.scope.files_analyzed, b: right.scope.files_analyzed, note: 'Files included in this bounded inspection.' },
    { label: 'Sample coverage', a: left.scope.coverage_percent, b: right.scope.coverage_percent, suffix: '%', note: 'Analyzed eligible files divided by eligible files found.' },
    ...metricNames.map(metric => ({ label: metric.label, a: left.summary[metric.key] as number | null, b: right.summary[metric.key] as number | null, note: 'Descriptive count; not a standalone quality rating.' })),
  ] : [], [left, right]);

  return (
    <div className="workspace-shell">
      <WorkspaceSidebar active="compare" />
      <main className="workspace-main">
        <div className="workspace-topbar">
          <div><p className="eyebrow">ENGINEERING ANALYSIS</p><h1>Repository comparison</h1><p className="muted">Inspect two connected repositories using the same bounded source-analysis methodology.</p></div>
        </div>

        <section style={{ ...panel, marginTop: 24 }}>
          <h2 style={{ marginTop: 0 }}>Choose repositories</h2>
          <p style={muted}>Both repositories are analyzed on demand. Analysis uses the default branch and may take a short time for larger projects.</p>
          {loadingRepos ? <p role="status">Loading connected repositories…</p> : repositories.length < 2 ? (
            <div role="status" className="notice">Connect at least two repositories in GitHub Integrations to compare them.</div>
          ) : (
            <>
              <div className="compare-selects">
                <label>Repository A
                  <select value={leftId} onChange={event => setLeftId(event.target.value)}>
                    {repositories.map(repo => <option key={repo.id} value={repo.id}>{repo.full_name}</option>)}
                  </select>
                </label>
                <label>Repository B
                  <select value={rightId} onChange={event => setRightId(event.target.value)}>
                    {repositories.map(repo => <option key={repo.id} value={repo.id}>{repo.full_name}</option>)}
                  </select>
                </label>
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 18 }}>
                <button className="btn" type="button" disabled={!canCompare || comparing} onClick={compare}>{comparing ? 'Analyzing repositories…' : 'Compare repositories'}</button>
                {hasCompared && left && right && <button className="btn ghost" type="button" onClick={() => exportComparison(left, right)}>Export CSV</button>}
              </div>
              {!canCompare && <p style={muted} role="status">Select two different repositories.</p>}
            </>
          )}
          {error && <p className="notice" role="alert">{error}</p>}
        </section>

        {hasCompared && left && right && <>
          <section style={{ ...panel, marginTop: 20 }}>
            <div className="compare-headings">
              <div><p style={muted}>REPOSITORY A</p><h2>{left.repository}</h2><p style={muted}>Branch: {left.branch}</p></div>
              <div><p style={muted}>REPOSITORY B</p><h2>{right.repository}</h2><p style={muted}>Branch: {right.branch}</p></div>
            </div>
            <div className="compare-score-grid">
              {[left, right].map((item, index) => <div key={item.repository} className="compare-score">
                <span style={muted}>{index === 0 ? 'A' : 'B'} · Maintenance signal index</span>
                <strong>{display(item.maintenance_health.score)}<small>/100</small></strong>
                <span style={muted}>{item.maintenance_health.band}</span>
              </div>)}
            </div>
          </section>

          <section style={{ ...panel, marginTop: 20 }}>
            <h2 style={{ marginTop: 0 }}>Side-by-side indicators</h2>
            <div className="compare-table-wrap">
              <table className="compare-table">
                <thead><tr><th>Indicator</th><th>{left.repository}</th><th>{right.repository}</th><th>Interpretation</th></tr></thead>
                <tbody>{rows.map(row => <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  <td>{display(row.a)}{'suffix' in row && row.suffix && row.a !== null ? row.suffix : ''}</td>
                  <td>{display(row.b)}{'suffix' in row && row.suffix && row.b !== null ? row.suffix : ''}</td>
                  <td>{row.note}</td>
                </tr>)}</tbody>
              </table>
            </div>
          </section>

          <section style={{ ...panel, marginTop: 20 }}>
            <h2 style={{ marginTop: 0 }}>Historical change</h2>
            <p style={muted}>Change between the two most recent saved source-analysis snapshots for each repository. The comparison run above creates a fresh snapshot.</p>
            {historyWarning && <p className="notice" role="status">{historyWarning}</p>}
            <div className="compare-table-wrap">
              <table className="compare-table">
                <thead><tr><th>Indicator</th><th>{left.repository}</th><th>{right.repository}</th></tr></thead>
                <tbody>
                  {[
                    { label: 'Maintenance signal index', key: 'score', group: 'maintenance_health' as const },
                    { label: 'Lines of code', key: 'total_lines', group: 'summary' as const },
                    { label: 'Functions detected', key: 'functions', group: 'summary' as const },
                    { label: 'Long functions', key: 'long_functions', group: 'summary' as const },
                    { label: 'TODO / FIXME markers', key: 'todo_markers', group: 'summary' as const },
                    { label: 'Maximum Python complexity', key: 'max_python_function_complexity', group: 'summary' as const },
                  ].map(metric => {
                    const a = snapshotDelta(leftHistory, metric.key, metric.group);
                    const b = snapshotDelta(rightHistory, metric.key, metric.group);
                    return <tr key={metric.key}>
                      <th scope="row">{metric.label}</th>
                      <td>{leftHistory.length < 2 ? 'Need 2 snapshots' : a === null ? 'Not available' : (a > 0 ? '+' : '') + a.toLocaleString()}</td>
                      <td>{rightHistory.length < 2 ? 'Need 2 snapshots' : b === null ? 'Not available' : (b > 0 ? '+' : '') + b.toLocaleString()}</td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
            <div className="compare-headings" style={{ marginTop: 14 }}>
              {[{ name: left.repository, history: leftHistory }, { name: right.repository, history: rightHistory }].map(item => <p key={item.name} style={muted}>
                {item.name} · {item.history.length} recent snapshots
                {item.history.length > 0 ? ' · Latest: ' + new Date(item.history[0].captured_at).toLocaleString() : ''}
              </p>)}
            </div>
            <p style={muted}>Positive and negative changes are descriptive deltas, not automatic good/bad judgments. For example, more lines or TODO markers do not necessarily indicate lower quality.</p>
          </section>

          <section style={{ ...panel, marginTop: 20 }}>
            <h2 style={{ marginTop: 0 }}>Analysis scope and limitations</h2>
            <div className="compare-headings">
              {[left, right].map(item => <div key={item.repository}>
                <h3>{item.repository}</h3>
                <p style={muted}>{item.scope.files_analyzed} of {item.scope.files_available} eligible files analyzed · {item.scope.coverage_percent === null ? 'Coverage unavailable' : item.scope.coverage_percent + '% coverage'}</p>
                {item.scope.truncated && <p className="notice">Analysis reached the file limit. This result represents a sample, not the entire repository.</p>}
                <p style={muted}>Generated: {new Date(item.generated_at).toLocaleString()}</p>
              </div>)}
            </div>
            <ul style={muted}>{Array.from(new Set([...left.methodology.limitations, ...right.methodology.limitations])).map(item => <li key={item}>{item}</li>)}</ul>
            <p style={muted}>The maintenance signal index is heuristic, not a definitive maintainability score. Compare repositories as diagnostic context, not as a ranking of developer or team performance.</p>
          </section>
        </>}
      </main>
    </div>
  );
}
