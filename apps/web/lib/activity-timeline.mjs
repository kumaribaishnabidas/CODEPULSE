/**
 * Apply timeline type and relative-window filters, then return a sorted copy.
 * The window is anchored to the API response timestamp for deterministic views.
 */
export function filterAndSortActivityEvents(events, { type = 'all', windowDays = 90, generatedAt, order = 'newest' } = {}) {
  const anchor = new Date(generatedAt).getTime();
  const days = Number(windowDays);
  if (!Number.isFinite(anchor) || !Number.isFinite(days) || days <= 0) return [];
  const cutoff = anchor - days * 24 * 60 * 60 * 1000;
  return events
    .filter((event) => type === 'all' || event.type === type)
    .filter((event) => {
      const occurred = new Date(event.occurred_at).getTime();
      return Number.isFinite(occurred) && occurred >= cutoff && occurred <= anchor;
    })
    .slice()
    .sort((a, b) => {
      const difference = new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime();
      return (order === 'oldest' ? difference : -difference) || a.id.localeCompare(b.id);
    });
}
