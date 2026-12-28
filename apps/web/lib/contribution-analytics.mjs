/**
 * Summarize only the weekly commit buckets returned by the API.
 * This deliberately does not fill missing weeks or extrapolate beyond the sample.
 */
export function summarizeCommitTrend(weeks) {
  const valid = (Array.isArray(weeks) ? weeks : []).filter((week) => {
    if (!week || typeof week.week_start !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(week.week_start) ||
        !Number.isFinite(week.commits) || week.commits < 0) {
      return false;
    }
    const parsed = new Date(week.week_start);
    return !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === week.week_start;
  });
  const totalCommits = valid.reduce((total, week) => total + week.commits, 0);
  const peakCommits = valid.reduce((peak, week) => Math.max(peak, week.commits), 0);
  return {
    totalCommits,
    weeksReported: valid.length,
    averagePerWeek: valid.length ? totalCommits / valid.length : 0,
    peakCommits,
  };
}
