import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="shell" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
      <section className="panel" style={{ width: 'min(620px, 100%)', textAlign: 'center', padding: '56px 28px' }}>
        <div className="eyebrow">404 · ROUTE NOT FOUND</div>
        <h1 style={{ font: '700 clamp(42px, 8vw, 72px)/1 "Space Grotesk"', letterSpacing: -3, margin: '18px 0' }}>Lost the signal?</h1>
        <p className="muted" style={{ lineHeight: 1.8, maxWidth: 430, margin: '0 auto' }}>
          This page does not exist or may have moved. Your workspace data has not been changed.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginTop: 28 }}>
          <Link className="btn" href="/">Back to home</Link>
          <Link className="btn ghost" href="/dashboard">Open dashboard</Link>
        </div>
      </section>
    </main>
  );
}
