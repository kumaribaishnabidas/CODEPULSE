'use client';

import { useEffect, useMemo, useState } from 'react';
import { authenticatedFetch } from '../lib-api';
import { summarizeCommitTrend } from '../lib/contribution-analytics.mjs';
import { serializeCsv } from '../lib/snapshot-csv.mjs';

type Contributor = {
  login: string | null;
  display_name: string;
  commits: number;
  authored_pull_requests: number;
  merged_pull_requests: number;
  reviews_given: number;
};
type CommitWeek = { week_start: string; commits: number };
type Contributions = {
  contributors: Contributor[];
  commit_trend: CommitWeek[];
  collaboration: {
    pull_requests_in_sample: number;
    reviewed_pull_requests: number;
    average_first_review_hours: number | null;
    merged_pull_requests_with_duration: number;
    average_merge_hours: number | null;
  };
  scope: {
    commits_returned: number;
    commit_sample_capped: boolean;
    pull_requests_returned: number;
    review_lookups_performed: number;
    reviews_sampled: boolean;
  };
  methodology: { notes: string[] };
  generated_at: string;
};

const panel: React.CSSProperties = {
  background: '#101a2a', border: '1px solid #24334b', borderRadius: 16, padding: 20,
};
const muted: React.CSSProperties = { color: '#9ba9bf', fontSize: 13 };

function downloadContributionCsv(data: Contributions) {
  const rows: unknown[][] = [
    ['CODEPULSE contribution analytics'],
    ['Generated at', data.generated_at],
    [],
    ['Collaboration metrics'],
    ['Pull requests sampled', data.collaboration.pull_requests_in_sample],
    ['Pull requests with review data', data.collaboration.reviewed_pull_requests],
    ['Average first review hours', data.collaboration.average_first_review_hours],
    ['Merged pull requests with duration', data.collaboration.merged_pull_requests_with_duration],
    ['Average merge hours', data.collaboration.average_merge_hours],
    [],
    ['Weekly commit trend'],
    ['Week starting', 'Commits'],
    ...data.commit_trend.map(week => [week.week_start, week.commits]),
    [],
    ['Contributor activity'],
    ['Contributor', 'GitHub login', 'Commits', 'Authored pull requests', 'Merged pull requests', 'Reviews given'],
    ...data.contributors.map(person => [
      person.display_name,
      person.login,
      person.commits,
      person.authored_pull_requests,
      person.merged_pull_requests,
      person.reviews_given,
    ]),
    [],
    ['Sampling scope'],
    ['Commits returned', data.scope.commits_returned],
    ['Commit sample capped', data.scope.commit_sample_capped],
    ['Pull requests returned', data.scope.pull_requests_returned],
    ['Review lookups performed', data.scope.review_lookups_performed],
    ['Reviews sampled', data.scope.reviews_sampled],
  ];
  const blob = new Blob([serializeCsv(rows)], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'codepulse-contribution-analytics.csv';
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function duration(value: number | null) {
  if (value === null) return 'Not enough data';
  if (value < 24) return `${value.toFixed(1)} hours`;
  return `${(value / 24).toFixed(1)} days`;
}

export default function ContributionPanel({ repositoryId }: { repositoryId: string }) {
  const [data, setData] = useState<Contributions | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retryCount, setRetryCount] = useState(0);
  const trendSummary = useMemo(
    () => summarizeCommitTrend(data?.commit_trend ?? []),
    [data?.commit_trend],
  );

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const response = await authenticatedFetch(`/repositories/${repositoryId}/contributions`);
        const result = await response.json();
        if (!response.ok) throw new Error(result.detail || 'Contribution analytics are unavailable.');
        if (active) setData(result);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Could not load contribution analytics.');
      } finally {
        if (active) setLoading(false);
      }
    }
    if (repositoryId) void load();
    return () => { active = false; };
  }, [repositoryId, retryCount]);

  return (
    <section aria-busy={loading} aria-labelledby="contribution-panel-title" style={{ ...panel, marginTop: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">TEAM ACTIVITY · LAST 90 DAYS</div>
          <h2 id="contribution-panel-title" style={{ font: '600 22px Space Grotesk', margin: '8px 0' }}>Contributions & collaboration</h2>
          <p style={muted}>Observable GitHub activity across contributors, pull requests and reviews.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {data && <span style={muted}>Updated {new Date(data.generated_at).toLocaleString()}</span>}
          {data && <button className="btn ghost" onClick={() => downloadContributionCsv(data)}>Export contribution CSV</button>}
          <button className="btn ghost" onClick={() => setRetryCount(value => value + 1)} disabled={loading} aria-label={loading ? 'Refreshing contribution analytics' : 'Refresh contribution analytics'}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>
      {loading && !data && <p className="muted" role="status" aria-live="polite">Loading contribution data from GitHub…</p>}
      {loading && data && <p className="muted" role="status" aria-live="polite">Refreshing contribution data… Your previous results remain available.</p>}
      {error && <div className="notice" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><span>{data ? `Refresh failed: ${error} Previous results are still shown.` : error}</span><button className="btn ghost" onClick={() => setRetryCount(value => value + 1)} disabled={loading}>Retry contributions</button></div>}
      {data ? <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginTop: 16 }}>
            <div style={{ background: '#0b1422', borderRadius: 12, padding: 14 }}>
              <div style={muted}>Average first review</div>
              <div style={{ font: '700 23px Space Grotesk', marginTop: 8 }}>{duration(data.collaboration.average_first_review_hours)}</div>
            </div>
            <div style={{ background: '#0b1422', borderRadius: 12, padding: 14 }}>
              <div style={muted}>Average merge time</div>
              <div style={{ font: '700 23px Space Grotesk', marginTop: 8 }}>{duration(data.collaboration.average_merge_hours)}</div>
            </div>
            <div style={{ background: '#0b1422', borderRadius: 12, padding: 14 }}>
              <div style={muted}>Pull requests sampled</div>
              <div style={{ font: '700 23px Space Grotesk', marginTop: 8 }}>{data.collaboration.pull_requests_in_sample}</div>
            </div>
            <div style={{ background: '#0b1422', borderRadius: 12, padding: 14 }}>
              <div style={muted}>PRs with review data</div>
              <div style={{ font: '700 23px Space Grotesk', marginTop: 8 }}>{data.collaboration.reviewed_pull_requests}</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 20, marginTop: 24 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                <h3 style={{ font: '600 17px Space Grotesk', margin: '0 0 6px' }}>Weekly commit trend</h3>
                <span style={muted}>{trendSummary.weeksReported} weeks reported</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8, margin: '10px 0 16px' }}>
                <div style={{ background: '#0b1422', borderRadius: 9, padding: 10 }}>
                  <div style={muted}>Commits in sample</div>
                  <strong style={{ display: 'block', font: '600 20px Space Grotesk', marginTop: 5 }}>{trendSummary.totalCommits}</strong>
                </div>
                <div style={{ background: '#0b1422', borderRadius: 9, padding: 10 }}>
                  <div style={muted}>Avg. active week</div>
                  <strong style={{ display: 'block', font: '600 20px Space Grotesk', marginTop: 5 }}>{trendSummary.averagePerWeek.toFixed(1)}</strong>
                </div>
                <div style={{ background: '#0b1422', borderRadius: 9, padding: 10 }}>
                  <div style={muted}>Peak week</div>
                  <strong style={{ display: 'block', font: '600 20px Space Grotesk', marginTop: 5 }}>{trendSummary.peakCommits}</strong>
                </div>
              </div>
              {data.commit_trend.length ? <div aria-label={`Weekly commits over ${trendSummary.weeksReported} reported weeks; ${trendSummary.totalCommits} commits in the returned sample`} role="img" style={{ display: 'grid', gap: 9 }}>
                {data.commit_trend.slice(-12).map(week => {
                  const width = trendSummary.peakCommits > 0 ? (week.commits / trendSummary.peakCommits) * 100 : 0;
                  return <div key={week.week_start} style={{ display: 'grid', gridTemplateColumns: '82px 1fr 28px', alignItems: 'center', gap: 9 }}>
                    <span style={muted}>{new Date(`${week.week_start}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                    <div title={`${week.commits} commits`} style={{ height: 10, background: '#1c2a40', borderRadius: 99, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${width}%`, background: '#65e0c1', borderRadius: 99, minWidth: week.commits > 0 ? 2 : 0 }} />
                    </div>
                    <span style={{ ...muted, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{week.commits}</span>
                  </div>;
                })}
              </div> : <p style={muted}>No dated commits were returned in this window.</p>}
              {data.scope.commit_sample_capped && <p style={{ color: '#ffbd69', fontSize: 12, lineHeight: 1.6 }}>The 100-commit API sample limit was reached. Weekly totals and averages may under-represent repository activity.</p>}
            </div>
            <div>
              <h3 style={{ font: '600 17px Space Grotesk', margin: '0 0 14px' }}>Contributor activity</h3>
              {data.contributors.length ? <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, textAlign: 'left' }}>
                  <caption style={{ ...muted, textAlign: 'left', paddingBottom: 8 }}>Top 12 contributors in the returned sample, ordered by observable events.</caption>
                  <thead><tr style={{ color: '#9ba9bf' }}>
                    <th scope="col" style={{ padding: '8px 6px' }}>Contributor</th><th scope="col" style={{ padding: '8px 6px' }}>Commits</th><th scope="col" style={{ padding: '8px 6px' }}>PRs</th><th scope="col" style={{ padding: '8px 6px' }}>Reviews</th>
                  </tr></thead>
                  <tbody>{data.contributors.slice(0, 12).map(person => <tr key={person.login || person.display_name} style={{ borderTop: '1px solid #24334b' }}>
                    <th scope="row" style={{ padding: '10px 6px', fontWeight: 600 }}>{person.login ? <a href={`https://github.com/${encodeURIComponent(person.login)}`} target="_blank" rel="noreferrer">{person.display_name}</a> : person.display_name}</th>
                    <td style={{ padding: '10px 6px' }}>{person.commits}</td>
                    <td style={{ padding: '10px 6px' }}>{person.authored_pull_requests}</td>
                    <td style={{ padding: '10px 6px' }}>{person.reviews_given}</td>
                  </tr>)}</tbody>
                </table>
              </div> : <p style={muted}>No contributor activity was returned in this window.</p>}
            </div>
          </div>
          {data.scope.reviews_sampled &&
            <p style={{ color: '#ffbd69', fontSize: 13, marginTop: 16 }}>Review sampling limit applies: review details were fetched for only {data.scope.review_lookups_performed} of {data.scope.pull_requests_returned} returned pull requests.</p>}
          <details style={{ marginTop: 16, color: '#9ba9bf', fontSize: 12 }}>
            <summary style={{ cursor: 'pointer' }}>Methodology and limitations</summary>
            <ul>{data.methodology.notes.map(note => <li key={note} style={{ marginTop: 6 }}>{note}</li>)}</ul>
          </details>
        </> : null}
    </section>
  );
}
