import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Developer Intelligence Platform',
  description: 'Explore GitHub repository activity, collaboration signals, work queues, and transparent source-health indicators with CODEPULSE.',
  alternates: { canonical: '/' },
};

export default function Home() {
  return <main className="shell landing">
    <nav className="nav landing-nav" aria-label="Main navigation">
      <a className="brand" href="/" aria-label="CODEPULSE home"><img className="brand-logo" src="/brand/codepulse-mark.svg" alt="" /><span className="brand-wordmark">CODE<span>PULSE</span></span></a>
      <div className="links"><a href="#features">Platform</a><a href="#how">How it works</a><a href="#principles">Our approach</a><a href="#faq">FAQ</a><a href="/login">Sign in</a></div>
      <a className="btn nav-cta" href="/register">Get started <span aria-hidden="true">↗</span></a>
    </nav>

    <section className="hero landing-hero">
      <div className="hero-copy">
        <div className="eyebrow"><span className="status-dot" /> ENGINEERING INTELLIGENCE PLATFORM</div>
        <h1>See the work.<br/><span>Understand the flow.</span></h1>
        <p>Turn GitHub activity into a clearer picture of how software moves. Follow repository momentum, pull-request flow and collaboration signals — grounded in real events, not made-up productivity scores.</p>
        <div className="actions"><a className="btn" href="/register">Create your workspace <span aria-hidden="true">↗</span></a><a className="btn ghost" href="#features">Explore the platform <span aria-hidden="true">↓</span></a></div>
        <div className="hero-note"><span className="note-line" /> READ-ONLY GITHUB DATA · TRANSPARENT METRICS · TEAM CONTEXT</div>
      </div>
      <div className="preview-wrap" aria-label="Illustrative CODEPULSE dashboard preview">
        <div className="preview-glow" />
        <div className="preview-window">
          <div className="preview-top"><div className="window-dots"><i/><i/><i/></div><span>CODEPULSE / WORKSPACE</span><span className="live-label"><i/> LIVE DATA VIEW</span></div>
          <div className="preview-body">
            <div className="preview-heading"><div><small>OVERVIEW / REPOSITORY PULSE</small><h2>Engineering activity</h2></div><span className="period-chip">LAST 30 DAYS⌄</span></div>
            <div className="preview-stats">
              <div><small>COMMITS</small><strong>128</strong><em>Repository events</em></div>
              <div><small>OPEN PULL REQUESTS</small><strong>12</strong><em>Awaiting next step</em></div>
              <div><small>MERGED PRS</small><strong>34</strong><em>Within this window</em></div>
            </div>
            <div className="preview-chart">
              <div className="chart-head"><div><small>ACTIVITY TREND</small><strong>Weekly contributions</strong></div><span>↗ Activity over time</span></div>
              <div className="chart-bars" aria-hidden="true">{[32,48,39,67,52,82,58,72,46,91,64,78,55,86,68,100,73,88,59,76].map((v,i)=><i key={i} style={{height:v+'%'}} />)}</div>
              <div className="chart-axis"><span>WEEK 01</span><span>WEEK 02</span><span>WEEK 03</span><span>WEEK 04</span></div>
            </div>
            <div className="preview-bottom"><span><i className="legend-dot mint"/> Commits</span><span><i className="legend-dot blue"/> Pull requests</span><span className="preview-footnote">Illustrative preview · not live account data</span></div>
          </div>
        </div>
        <div className="floating-note"><span className="floating-icon">↗</span><div><strong>Evidence over assumptions</strong><small>Every signal has a source.</small></div></div>
      </div>
    </section>

    <section className="signal-strip"><span>BUILT FOR TEAMS THAT VALUE</span><strong>CLARITY</strong><b>·</b><strong>TRACEABILITY</strong><b>·</b><strong>HEALTHIER DELIVERY</strong><b>·</b><strong>REAL ENGINEERING CONTEXT</strong></section>

    <section id="features" className="feature-section">
      <div className="section-intro"><div className="eyebrow">ONE WORKSPACE / MULTIPLE SIGNALS</div><h2>Understand what’s happening<br/><span>across your repositories.</span></h2><p>Bring the important parts of your development workflow into one focused view, without turning activity counts into people scores.</p></div>
      <div className="feature-grid">
        <article className="feature-card feature-wide"><div className="feature-index">01 / REPOSITORY ACTIVITY</div><div className="feature-symbol">⌁</div><h3>Follow the pulse</h3><p>Review recent commits, repository movement and contribution trends over time.</p><span className="feature-link">ACTIVITY SIGNALS <b>↗</b></span></article>
        <article className="feature-card"><div className="feature-index">02 / DELIVERY FLOW</div><div className="feature-symbol blue-symbol">⇄</div><h3>See the review path</h3><p>Understand open and merged pull requests, review activity and delivery timing.</p><span className="feature-link">PULL REQUEST INSIGHTS <b>↗</b></span></article>
        <article className="feature-card"><div className="feature-index">03 / WORK VISIBILITY</div><div className="feature-symbol violet-symbol">◎</div><h3>Spot work needing attention</h3><p>Surface stale issues, pending reviews, draft PRs and unassigned work.</p><span className="feature-link">ATTENTION QUEUE <b>↗</b></span></article>
        <article className="feature-card"><div className="feature-index">04 / SOURCE INDICATORS</div><div className="feature-symbol amber-symbol">⌘</div><h3>Inspect code structure</h3><p>Explore bounded static source indicators with clear methodology and limitations.</p><span className="feature-link">CODE QUALITY <b>↗</b></span></article>
      </div>
    </section>

    <section id="how" className="workflow-section">
      <div><div className="eyebrow">GET STARTED IN THREE STEPS</div><h2>From repository<br/><span>to understanding.</span></h2><p>Connect the source, choose the repositories that matter and explore the signals in one workspace.</p><a className="text-link" href="/register">Start with CODEPULSE <b>↗</b></a></div>
      <div className="workflow-list">
        <article><span>01</span><div><h3>Connect GitHub</h3><p>Authorize read-only access to the public repository data available to your integration.</p></div></article>
        <article><span>02</span><div><h3>Select your repositories</h3><p>Import the projects you want to understand and keep the workspace focused.</p></div></article>
        <article><span>03</span><div><h3>Explore the evidence</h3><p>Review activity, collaboration, code indicators and work queues with their limitations in view.</p></div></article>
      </div>
    </section>

    <section id="principles" className="principles-section"><div className="principle-mark">“</div><div><div className="eyebrow">A MORE RESPONSIBLE WAY TO READ ENGINEERING DATA</div><h2>Activity is a signal.<br/><span>Not a performance score.</span></h2><p>Commit counts alone cannot explain engineering impact. CODEPULSE presents observable repository events and explains how its metrics are calculated, so teams can use data as context for better conversations — not as a substitute for judgment.</p></div></section>

    <section id="faq" className="faq-section" aria-labelledby="faq-title">
      <div className="eyebrow">COMMON QUESTIONS</div>
      <h2 id="faq-title">Know what the signals mean.</h2>
      <div className="faq-list">
        <details><summary>Does CODEPULSE measure individual developer productivity?</summary><p>No. It reports repository events and workflow timings as context. It does not calculate individual productivity, effort, or skill scores.</p></details>
        <details><summary>Does CODEPULSE change my GitHub repositories?</summary><p>The current integrations are designed for read-only repository metadata and activity. CODEPULSE does not create commits, issues, pull requests, or modify repository content.</p></details>
        <details><summary>Are the source-quality results a security audit?</summary><p>No. Source inspection is bounded to an eligible file sample and uses lightweight metrics and heuristics. It does not execute code or replace a full parser, linter, or security review.</p></details>
        <details><summary>Is repository activity continuously streamed?</summary><p>No. The dashboard requests current GitHub data when the workspace loads or a user refreshes it. Historical snapshots are recorded after successful analyses.</p></details>
        <details><summary>Can I analyze private repositories?</summary><p>The current GitHub App import and personal OAuth flows support public repository metadata and activity. Private repository access is not available in the current implementation; it would require a separately reviewed permission and security change.</p></details>
      </div>
    </section>

    <footer className="landing-footer"><div><a className="brand" href="/"><img className="brand-logo" src="/brand/codepulse-mark.svg" alt="" /><span className="brand-wordmark">CODE<span>PULSE</span></span></a><span>Developer intelligence, grounded in real repository data.</span></div><div className="footer-links"><a href="#faq">FAQ</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="https://github.com/kumaribaishnabidas/CODEPULSE">GitHub</a><a href="/login">Sign in</a></div></footer>
  </main>;
}
