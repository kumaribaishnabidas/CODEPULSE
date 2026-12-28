export default function DashboardSkeleton() {
  return (
    <section className="dashboard-skeleton" aria-label="Loading workspace" role="status" aria-live="polite">
      <span className="sr-only">Loading workspace data…</span>
      <div className="skeleton-heading"><i /><i /><i /></div>
      <div className="skeleton-metrics">
        {Array.from({ length: 4 }, (_, index) => <div className="skeleton-card" key={index}><i /><i /></div>)}
      </div>
      <div className="skeleton-panels">
        {Array.from({ length: 3 }, (_, index) => <div className="skeleton-card skeleton-list" key={index}><i /><i /><i /><i /></div>)}
      </div>
    </section>
  );
}
