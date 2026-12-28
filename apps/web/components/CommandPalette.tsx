'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

const commands = [
  { label: 'Open dashboard', description: 'Repository activity and engineering signals', href: '/dashboard', keywords: 'workspace repositories analytics' },
  { label: 'GitHub integrations', description: 'Connect GitHub and manage imported repositories', href: '/settings/integrations', keywords: 'github connect settings import' },
  { label: 'Your profile', description: 'Manage your account display name', href: '/profile', keywords: 'account name profile' },
  { label: 'Privacy policy', description: 'Review data handling information', href: '/privacy', keywords: 'privacy data policy' },
  { label: 'Terms of service', description: 'Review service terms', href: '/terms', keywords: 'terms legal service' },
  { label: 'Sign in', description: 'Access your CODEPULSE workspace', href: '/login', keywords: 'login auth account' },
  { label: 'Create account', description: 'Register a CODEPULSE account', href: '/register', keywords: 'signup register account' },
  { label: 'Home', description: 'Return to the product overview', href: '/', keywords: 'landing overview' },
];

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return commands;
    return commands.filter((item) =>
      `${item.label} ${item.description} ${item.keywords}`.toLowerCase().includes(term),
    );
  }, [query]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((current) => !current);
      } else if (event.key === 'Escape') {
        setOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      inputRef.current?.focus();
      return () => triggerRef.current?.focus();
    }
  }, [open]);

  useEffect(() => setActive(0), [query]);

  function navigate(href: string) {
    window.location.assign(href);
  }

  return (
    <>
      <button ref={triggerRef} className="command-trigger" type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}>
        <span aria-hidden="true">⌕</span><span>Quick navigation</span><kbd>⌘ K</kbd>
      </button>
      {open && (
        <div className="command-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <section className="command-dialog" role="dialog" aria-modal="true" aria-label="Quick navigation" onKeyDown={(event) => {
            if (event.key !== 'Tab') return;
            const focusable = event.currentTarget.querySelectorAll<HTMLElement>('input:not(:disabled), button:not(:disabled), [tabindex]:not([tabindex="-1"])');
            if (!focusable.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
          }}>
            <label className="command-search">
              <span aria-hidden="true">⌕</span>
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown') { event.preventDefault(); setActive((value) => Math.max(0, Math.min(value + 1, filtered.length - 1))); }
                  if (event.key === 'ArrowUp') { event.preventDefault(); setActive((value) => Math.max(value - 1, 0)); }
                  if (event.key === 'Enter' && filtered[active]) navigate(filtered[active].href);
                }}
                placeholder="Search pages and actions…"
                aria-label="Search pages and actions"
                aria-controls="command-results"
                aria-activedescendant={filtered[active] ? `command-option-${active}` : undefined}
              />
              <kbd>ESC</kbd>
            </label>
            <div id="command-results" className="command-results" role="listbox" aria-label="Navigation results">
              {filtered.length ? filtered.map((item, index) => (
                <button
                  type="button"
                  role="option"
                  id={`command-option-${index}`}
                  aria-selected={active === index}
                  className={`command-option${active === index ? ' is-active' : ''}`}
                  key={item.href}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => navigate(item.href)}
                >
                  <span className="command-option-icon" aria-hidden="true">↗</span>
                  <span><strong>{item.label}</strong><small>{item.description}</small></span>
                  <kbd>↵</kbd>
                </button>
              )) : <p className="command-empty">No matching pages. Try “dashboard” or “GitHub”.</p>}
            </div>
            <footer className="command-footer"><span>Navigate with ↑ ↓</span><span>Open with ↵</span><span>Close with ESC</span></footer>
          </section>
        </div>
      )}
    </>
  );
}
