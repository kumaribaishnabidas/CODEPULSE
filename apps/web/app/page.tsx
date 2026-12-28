export default function Home() {
  return <main className="shell">
    <nav className="nav"><a className="brand" href="/">CODE<span>PULSE</span></a><div className="links"><a href="#features">Platform</a><a href="#how">How it works</a><a href="/login">Sign in</a></div><a className="btn" href="/register">Get started</a></nav>
    <section className="hero"><div className="eyebrow">ENGINEERING SIGNAL, WITHOUT THE NOISE</div><h1>See the work behind the code.</h1><p>CODEPULSE turns repository activity into clear engineering insights. Understand commits, pull requests, issues and team activity from the data your team already creates.</p><div className="actions"><a className="btn" href="/register">Create your workspace</a><a className="btn ghost" href="#features">Explore platform</a></div></section>
    <section id="features" className="grid"><article className="panel"><div className="eyebrow">01 / ACTIVITY</div><h2>Repository pulse</h2><p className="muted">Track commit and contribution trends across connected repositories.</p></article><article className="panel"><div className="eyebrow">02 / DELIVERY</div><h2>Pull request flow</h2><p className="muted">Understand review and merge patterns using actual GitHub events.</p></article><article className="panel"><div className="eyebrow">03 / HEALTH</div><h2>Issue visibility</h2><p className="muted">See open work and issue movement without inventing productivity scores.</p></article></section>
    <p id="how" className="muted">Connect GitHub → choose repositories → sync source activity → explore evidence-based reports.</p>
  </main>;
}
