export type CommitWeek = { week_start: string; commits: number };
export type CommitTrendSummary = {
  totalCommits: number;
  weeksReported: number;
  averagePerWeek: number;
  peakCommits: number;
};
export function summarizeCommitTrend(weeks: CommitWeek[]): CommitTrendSummary;
