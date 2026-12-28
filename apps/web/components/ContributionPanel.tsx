'use client';

import { useEffect, useState } from 'react';
import { authenticatedFetch } from '../lib-api';
type Contributor = {
  login: string | null;
  display_name: string;
  commits: number;
  authored_pull_requests: number;
  merged_pull_requests: number;
  reviews_given: number;
};
type Contributions = {
  contributors: Contributor[];
  commit_trend: Array<{ week_start: string; commits: number }>;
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

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      setData(null);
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
    <section style={{ ...panel, marginTop: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">TEAM ACTIVITY · LAST 90 DAYS</div>
          <h2 style={{ font: '600 22px Space Grotesk', margin: '8px 0' }}>Contributions & collaboration</h2>
          <p style={muted}>Observable GitHub activity across contributors, pull requests and reviews.</p>
        </div>
        {data && <span style={muted}>Updated {new Date(data.generated_at).toLocaleString()}</span>}
      </div>
      {loading ? <p className="muted">Loading contribution data from GitHub…</p> :
        error ? <div className="notice" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><span>{error}</span><button className="btn ghost" onClick={() => setRetryCount(value => value + 1)}>Retry contributions</button></div> :
        data ? <>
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
              <h3 style={{ font: '600 17px Space Grotesk', margin: '0 0 14px' }}>Weekly commit trend</h3>
              {data.commit_trend.length ? <div style={{ display: 'grid', gap: 9 }}>
                {data.commit_trend.slice(-12).map(week => {
                  const maximum = Math.max(1, ...data.commit_trend.map(item => item.commits));
                  return <div key={week.week_start} style={{ display: 'grid', gridTemplateColumns: '82px 1fr 28px', alignItems: 'center', gap: 9 }}>
                    <span style={muted}>{new Date(`${week.week_start}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                    <div style={{ height: 9, background: '#1c2a40', borderRadius: 99, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${(week.commits / maximum) * 100}%`, background: '#65e0c1', borderRadius: 99 }} />
                    </div>
                    <span style={{ ...muted, textAlign: 'right' }}>{week.commits}</span>
                  </div>;
                })}
              </div> : <p style={muted}>No dated commits were returned in this window.</p>}
            </div>
            <div>
              <h3 style={{ font: '600 17px Space Grotesk', margin: '0 0 14px' }}>Contributor activity</h3>
              {data.contributors.length ? <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, textAlign: 'left' }}>
                  <thead><tr style={{ color: '#9ba9bf' }}>
                    <th style={{ padding: '8px 6px' }}>Contributor</th><th style={{ padding: '8px 6px' }}>Commits</th><th style={{ padding: '8px 6px' }}>PRs</th><th style={{ padding: '8px 6px' }}>Reviews</th>
                  </tr></thead>
                  <tbody>{data.contributors.slice(0, 12).map(person => <tr key={person.login || person.display_name} style={{ borderTop: '1px solid #24334b' }}>
                    <td style={{ padding: '10px 6px', fontWeight: 600 }}>{person.login ? <a href={`https://github.com/${encodeURIComponent(person.login)}`} target="_blank" rel="noreferrer">{person.display_name}</a> : person.display_name}</td>
                    <td style={{ padding: '10px 6px' }}>{person.commits}</td>
                    <td style={{ padding: '10px 6px' }}>{person.authored_pull_requests}</td>
                    <td style={{ padding: '10px 6px' }}>{person.reviews_given}</td>
                  </tr>)}</tbody>
                </table>
              </div> : <p style={muted}>No contributor activity was returned in this window.</p>}
            </div>
          </div>
          {(data.scope.commit_sample_capped || data.scope.reviews_sampled) &&
            <p style={{ color: '#ffbd69', fontSize: 13, marginTop: 16 }}>Sampling limits apply: {data.scope.commit_sample_capped ? 'the 100-commit result cap was reached. ' : ''}{data.scope.reviews_sampled ? 'reviews were fetched for only the 15 most recently updated pull requests.' : ''}</p>}
          <details style={{ marginTop: 16, color: '#9ba9bf', fontSize: 12 }}>
            <summary style={{ cursor: 'pointer' }}>Methodology and limitations</summary>
            <ul>{data.methodology.notes.map(note => <li key={note} style={{ marginTop: 6 }}>{note}</li>)}</ul>
          </details>
        </> : null}
    </section>
  );
}
