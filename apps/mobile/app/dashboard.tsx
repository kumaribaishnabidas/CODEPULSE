import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';

const API = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

type Repo = {
  id: string;
  full_name: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
};
type Insights = {
  metrics: {
    commits_last_30_days: number;
    open_pull_requests: number;
    merged_pull_requests_last_30_days: number;
    open_issues: number;
  };
  recent_commits: Array<{ sha: string; message: string; author: string }>;
};
type Contributions = {
  contributors: Array<{ login: string | null; display_name: string; commits: number; authored_pull_requests: number; reviews_given: number }>;
  collaboration: { average_first_review_hours: number | null; average_merge_hours: number | null; pull_requests_in_sample: number };
  scope: { commit_sample_capped: boolean; reviews_sampled: boolean };
};
type WorkQueue = {
  summary: {
    stale_pull_requests: number;
    pull_requests_awaiting_requested_reviewers: number;
    draft_pull_requests: number;
    stale_issues: number;
    unassigned_issues: number;
  };
  scope: { sample_may_be_truncated: boolean };
};
type Quality = {
  scope: { files_analyzed: number; files_available: number; truncated: boolean };
  summary: {
    total_lines: number;
    long_files: number;
    long_functions: number;
    todo_markers: number;
    average_python_function_complexity: number;
  };
};

export default function Dashboard() {
  const [name, setName] = useState('');
  const [repos, setRepos] = useState<Repo[]>([]);
  const [selected, setSelected] = useState('');
  const [insights, setInsights] = useState<Insights | null>(null);
  const [quality, setQuality] = useState<Quality | null>(null);
  const [contributions, setContributions] = useState<Contributions | null>(null);
  const [workQueue, setWorkQueue] = useState<WorkQueue | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const request = useCallback(async (path: string) => {
    const token = await SecureStore.getItemAsync('cp_access');
    if (!token) {
      router.replace('/login');
      throw new Error('Your session has expired. Sign in again.');
    }
    const response = await fetch(`${API}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = response.status === 204 ? null : await response.json();
    if (!response.ok) {
      throw new Error(data?.detail || 'Unable to load workspace data.');
    }
    return data;
  }, []);

  const loadRepository = useCallback(async (repositoryId: string) => {
    if (!repositoryId) {
      setInsights(null);
      setQuality(null);
      setContributions(null);
      setWorkQueue(null);
      return;
    }
    setRefreshing(true);
    setError('');
    try {
      const activity = await request(`/repositories/${repositoryId}/insights`);
      setInsights(activity);
      try {
        setQuality(await request(`/repositories/${repositoryId}/code-quality`));
      } catch {
        setQuality(null);
      }
      try {
        setContributions(await request(`/repositories/${repositoryId}/contributions`));
      } catch {
        setContributions(null);
      }
      try {
        setWorkQueue(await request(`/repositories/${repositoryId}/work-queue`));
      } catch {
        setWorkQueue(null);
      }
    } catch (err) {
      setInsights(null);
      setQuality(null);
      setContributions(null);
      setWorkQueue(null);
      setError(err instanceof Error ? err.message : 'Could not load repository data.');
    } finally {
      setRefreshing(false);
    }
  }, [request]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [user, repositoryList] = await Promise.all([
          request('/auth/me'),
          request('/integrations/github/repositories'),
        ]);
        if (!active) return;
        setName(user.full_name);
        setRepos(repositoryList);
        if (repositoryList.length > 0) {
          setSelected(repositoryList[0].id);
          await loadRepository(repositoryList[0].id);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load workspace.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [request, loadRepository]);

  async function signOut() {
    await SecureStore.deleteItemAsync('cp_access');
    await SecureStore.deleteItemAsync('cp_refresh');
    router.replace('/login');
  }

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color="#65e0c1" size="large" /></View>;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>CODE<Text style={styles.brandAccent}>PULSE</Text></Text>
          <Text style={styles.muted}>Developer intelligence</Text>
        </View>
        <Pressable onPress={signOut} style={styles.secondaryButton}>
          <Text style={styles.secondaryText}>Sign out</Text>
        </Pressable>
      </View>

      <Text style={styles.greeting}>Welcome, {name}</Text>
      <Text style={styles.muted}>Live signals from your connected GitHub repositories.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {repos.length === 0 ? (
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>No repositories imported</Text>
          <Text style={styles.copy}>Connect GitHub and synchronize your public repositories from the CODEPULSE web app. Your repository data will appear here after synchronization.</Text>
        </View>
      ) : (
        <>
          <Text style={styles.sectionTitle}>Your repositories</Text>
          {repos.map((repo) => (
            <Pressable
              key={repo.id}
              onPress={() => { setSelected(repo.id); loadRepository(repo.id); }}
              style={[styles.repo, selected === repo.id && styles.repoSelected]}
            >
              <Text style={styles.repoName}>{repo.full_name}</Text>
              <Text style={styles.muted}>{repo.language || 'Language not detected'} · ★ {repo.stars} · Forks {repo.forks}</Text>
              {repo.description ? <Text style={styles.copy}>{repo.description}</Text> : null}
            </Pressable>
          ))}

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Repository activity</Text>
            <Pressable onPress={() => loadRepository(selected)} disabled={refreshing}>
              <Text style={styles.link}>{refreshing ? 'Loading…' : 'Refresh'}</Text>
            </Pressable>
          </View>
          {refreshing && !insights ? <ActivityIndicator color="#65e0c1" /> : null}
          {insights ? (
            <View style={styles.metricGrid}>
              <Metric label="Commits · 30 days" value={insights.metrics.commits_last_30_days} />
              <Metric label="Open pull requests" value={insights.metrics.open_pull_requests} />
              <Metric label="Merged PRs · 30 days" value={insights.metrics.merged_pull_requests_last_30_days} />
              <Metric label="Open issues" value={insights.metrics.open_issues} />
            </View>
          ) : null}

          <View style={styles.panel}>
            <Text style={styles.panelTitle}>Contributions & collaboration · 90 days</Text>
            {contributions ? (
              <>
                <View style={styles.qualityRow}>
                  <Text style={styles.muted}>Average first review</Text>
                  <Text style={styles.value}>{contributions.collaboration.average_first_review_hours === null ? 'N/A' : `${contributions.collaboration.average_first_review_hours.toFixed(1)} h`}</Text>
                </View>
                <View style={styles.qualityRow}>
                  <Text style={styles.muted}>Average merge time</Text>
                  <Text style={styles.value}>{contributions.collaboration.average_merge_hours === null ? 'N/A' : `${contributions.collaboration.average_merge_hours.toFixed(1)} h`}</Text>
                </View>
                <Text style={[styles.muted, { marginTop: 10 }]}>Contributor activity</Text>
                {contributions.contributors.slice(0, 8).map((person) => (
                  <View key={person.login || person.display_name} style={styles.qualityRow}>
                    <Text style={styles.muted}>{person.display_name}</Text>
                    <Text style={styles.value}>{person.commits} commits · {person.authored_pull_requests} PRs · {person.reviews_given} reviews</Text>
                  </View>
                ))}
                {contributions.scope.commit_sample_capped || contributions.scope.reviews_sampled ? (
                  <Text style={styles.warning}>Sampling limits apply; see the web dashboard for methodology details.</Text>
                ) : null}
              </>
            ) : (
              <Text style={styles.copy}>Contribution analytics are unavailable right now. Refresh the repository to try again.</Text>
            )}
          </View>

          <View style={styles.panel}>
            <Text style={styles.panelTitle}>Repository attention queue</Text>
            {workQueue ? (
              <>
                <View style={styles.qualityRow}><Text style={styles.muted}>Stale pull requests · 7+ days</Text><Text style={styles.value}>{workQueue.summary.stale_pull_requests}</Text></View>
                <View style={styles.qualityRow}><Text style={styles.muted}>Awaiting requested review</Text><Text style={styles.value}>{workQueue.summary.pull_requests_awaiting_requested_reviewers}</Text></View>
                <View style={styles.qualityRow}><Text style={styles.muted}>Draft pull requests</Text><Text style={styles.value}>{workQueue.summary.draft_pull_requests}</Text></View>
                <View style={styles.qualityRow}><Text style={styles.muted}>Stale issues · 14+ days</Text><Text style={styles.value}>{workQueue.summary.stale_issues}</Text></View>
                <View style={styles.qualityRow}><Text style={styles.muted}>Unassigned issues</Text><Text style={styles.value}>{workQueue.summary.unassigned_issues}</Text></View>
                {workQueue.scope.sample_may_be_truncated ? <Text style={styles.warning}>Queue is sampled to 50 pull requests and 50 issues.</Text> : null}
              </>
            ) : (
              <Text style={styles.copy}>Work queue data is unavailable right now. Refresh the repository to try again.</Text>
            )}
          </View>

          <View style={styles.panel}>
            <Text style={styles.panelTitle}>Code quality indicators</Text>
            {quality ? (
              <>
                <Text style={styles.copy}>{quality.scope.files_analyzed} of {quality.scope.files_available} eligible source files analyzed</Text>
                <View style={styles.qualityRow}><Text style={styles.muted}>Source lines</Text><Text style={styles.value}>{quality.summary.total_lines}</Text></View>
                <View style={styles.qualityRow}><Text style={styles.muted}>Long files</Text><Text style={styles.value}>{quality.summary.long_files}</Text></View>
                <View style={styles.qualityRow}><Text style={styles.muted}>Long functions</Text><Text style={styles.value}>{quality.summary.long_functions}</Text></View>
                <View style={styles.qualityRow}><Text style={styles.muted}>TODO / FIXME markers</Text><Text style={styles.value}>{quality.summary.todo_markers}</Text></View>
                <View style={styles.qualityRow}><Text style={styles.muted}>Average Python complexity</Text><Text style={styles.value}>{quality.summary.average_python_function_complexity}</Text></View>
                {quality.scope.truncated ? <Text style={styles.warning}>Analysis limit reached; some source files were not inspected.</Text> : null}
              </>
            ) : (
              <Text style={styles.copy}>Source indicators will appear when analysis is available. The report is bounded and does not execute repository code.</Text>
            )}
          </View>

          {insights?.recent_commits?.length ? (
            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Recent commits</Text>
              {insights.recent_commits.map((commit) => (
                <View key={commit.sha} style={styles.commit}>
                  <Text style={styles.commitMessage}>{commit.message || 'Commit'}</Text>
                  <Text style={styles.muted}>{commit.sha} · {commit.author}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </>
      )}
      <Text style={styles.footnote}>Activity data comes from GitHub. Source metrics are heuristic indicators, not a definitive quality score or productivity rating.</Text>
    </ScrollView>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#080d18' },
  content: { padding: 20, paddingTop: 54, paddingBottom: 48 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#080d18' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 34 },
  brand: { color: '#edf2ff', fontSize: 20, fontWeight: '900', letterSpacing: -0.8 },
  brandAccent: { color: '#65e0c1' },
  greeting: { color: '#edf2ff', fontSize: 29, fontWeight: '800', marginBottom: 6 },
  muted: { color: '#9ba9bf', fontSize: 13, lineHeight: 19 },
  copy: { color: '#b8c4d8', fontSize: 14, lineHeight: 21, marginTop: 8 },
  error: { color: '#ffbd69', marginTop: 16, lineHeight: 21 },
  sectionTitle: { color: '#edf2ff', fontSize: 19, fontWeight: '700', marginTop: 26, marginBottom: 12 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { color: '#65e0c1', fontWeight: '700', marginTop: 20 },
  repo: { borderWidth: 1, borderColor: '#24334b', backgroundColor: '#101a2a', borderRadius: 13, padding: 15, marginBottom: 10 },
  repoSelected: { borderColor: '#65e0c1' },
  repoName: { color: '#edf2ff', fontWeight: '700', fontSize: 15, marginBottom: 5 },
  panel: { backgroundColor: '#101a2a', borderWidth: 1, borderColor: '#24334b', borderRadius: 15, padding: 17, marginTop: 18 },
  panelTitle: { color: '#edf2ff', fontSize: 17, fontWeight: '700', marginBottom: 10 },
  secondaryButton: { borderWidth: 1, borderColor: '#31415c', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 9 },
  secondaryText: { color: '#edf2ff', fontWeight: '600' },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  metric: { width: '48%', minHeight: 90, backgroundColor: '#101a2a', borderWidth: 1, borderColor: '#24334b', borderRadius: 13, padding: 13 },
  metricValue: { color: '#edf2ff', fontSize: 27, fontWeight: '800', marginTop: 10 },
  qualityRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#24334b', paddingVertical: 10 },
  value: { color: '#edf2ff', fontWeight: '700' },
  warning: { color: '#ffbd69', fontSize: 12, marginTop: 10 },
  commit: { borderTopWidth: 1, borderTopColor: '#24334b', paddingVertical: 11 },
  commitMessage: { color: '#edf2ff', fontWeight: '600', marginBottom: 5 },
  footnote: { color: '#71819b', fontSize: 11, lineHeight: 17, marginTop: 20 },
});
