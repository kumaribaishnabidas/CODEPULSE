/**
 * Summarize only the weekly commit buckets returned by the API.
 * This deliberately does not fill missing weeks or extrapolate beyond the sample.
 */
export function summarizeCommitTrend(weeks) {
  const valid = (Array.isArray(weeks) ? weeks : []).filter(
    (week) => week && typeof week.week_start === 'string' &&
      Number.isFinite(week.commits) && week.commits >= 0,
  );
  const totalCommits = valid.reduce((total, week) => total + week.commits, 0);
  const peakCommits = valid.reduce((peak, week) => Math.max(peak, week.commits), 0);
  return {
    totalCommits,
    weeksReported: valid.length,
    averagePerWeek: valid.length ? totalCommits / valid.length : 0,
    peakCommits,
  };
}
