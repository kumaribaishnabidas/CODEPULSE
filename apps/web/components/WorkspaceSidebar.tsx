type WorkspaceSidebarProps = { active: 'dashboard' | 'activity' | 'compare' | 'integrations' | 'profile' };

export default function WorkspaceSidebar({ active }: WorkspaceSidebarProps) {
  return (
    <aside className="workspace-sidebar" aria-label="Workspace navigation">
      <a className="brand" href="/" aria-label="CODEPULSE home"><img className="brand-logo" src="/brand/codepulse-mark.svg" alt="" /><span className="brand-wordmark">CODE<span>PULSE</span></span></a>
      <div className="workspace-label">WORKSPACE</div>
      <nav className="workspace-nav">
        <a className={active === 'dashboard' ? 'active' : ''} href="/dashboard"><span aria-hidden="true">▦</span> Overview</a>
        <a className={active === 'activity' ? 'active' : ''} href="/dashboard/activity"><span aria-hidden="true">◷</span> Activity timeline</a>
        <a className={active === 'compare' ? 'active' : ''} href="/dashboard/compare"><span aria-hidden="true">⇄</span> Compare repositories</a>
        <a className={active === 'integrations' ? 'active' : ''} href="/settings/integrations"><span aria-hidden="true">⌘</span> Integrations</a>
        <a className={active === 'profile' ? 'active' : ''} href="/profile"><span aria-hidden="true">◉</span> Profile</a>
      </nav>
      <div className="workspace-sidebar-bottom">
        <div className="workspace-sidebar-note"><span className="status-dot" /> Connected data, clear signals.</div>
        <a href="/" className="workspace-back-link">← Back to product site</a>
      </div>
    </aside>
  );
}
