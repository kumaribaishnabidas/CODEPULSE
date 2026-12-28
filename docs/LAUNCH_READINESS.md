# CODEPULSE Design and Launch Readiness

This checklist adapts the supplied visual-design, website-launch, and application-security reviews to the actual CODEPULSE product. It is an engineering review aid, not a claim that every item is already complete.

Use it during UI reviews, pull requests, and before each public release. Record evidence for checks that depend on a live deployment.

## 1. Visual quality: avoid the template look

These are warning signs to review, not universal bans. A gradient, icon, radius, animation, or card can be correct when it has a clear product purpose. The goal is a coherent interface with real product evidence, readable hierarchy, and restrained visual language. Visual polish never takes priority over responsive behavior, accessibility, or truthful product states.

- [ ] Harsh gradients used as decoration instead of hierarchy or data encoding.
- [ ] Default icon-library usage without a consistent icon system or clear meaning.
- [ ] Pure-white page backgrounds that reduce contrast or make the interface feel generic.
- [ ] Rainbow coloring where colors do not encode stable semantic states.
- [ ] Drop shadows used on every panel, card, and control.
- [ ] Repetitive three-feature-card rows with identical content hierarchy.
- [ ] Emojis used as a substitute for product icons, status labels, or visual assets.
- [ ] Liquid-glass effects that reduce legibility or add decoration without function.
- [ ] Em dashes and other punctuation patterns repeated as a substitute for concise copy editing.
- [ ] Generic font choices such as Inter, Geist, or Space Grotesk used without a deliberate typographic system.
- [ ] Colored left stripes used as the default treatment for every card or section.
- [ ] Fake testimonials, invented customer logos, or unsupported social proof.
- [ ] Bento grids used because they are fashionable rather than because the content requires them.
- [ ] Decorative terminal-window mockups that do not demonstrate a working product.
- [ ] Repetitive contrast formulas such as “it's not X, it's Y” across marketing copy.
- [ ] Checkmark bullets used decoratively instead of communicating verified completion.
- [ ] Three-tier pricing tables without real plans, entitlements, and billing.
- [ ] No real product demo, or a mockup presented as live account data.
- [ ] Soft, oversized corner radii applied indiscriminately.
- [ ] Purple-and-black palettes selected by default without brand or accessibility rationale.
- [ ] Missing skeleton/loading states for data-backed screens.
- [ ] Radial orbs and blurred glows added only to fill empty space.
- [ ] Dot grids used as generic background decoration.
- [ ] Sparkle icons used without a real AI or automation action behind them.
- [ ] Animated arrows that distract or imply unsupported interactions.
- [ ] Missing or incomplete Terms of Service.
- [ ] Missing or incomplete Privacy Policy.
- [ ] Hover animations applied to every element, including controls that should remain stable.
- [ ] Neon colors that fail contrast or compete with data.
- [ ] Generic pastel palettes with insufficient semantic contrast.

### CODEPULSE visual direction

- Prefer a restrained dark neutral palette with one primary accent and limited semantic colors.
- Use a system font stack unless a licensed, intentionally selected typeface materially improves the identity.
- Prefer flat, clearly separated surfaces and borders over decorative glow and repeated shadows.
- Use cards only when they group related information; vary layout according to content density rather than forcing a three-card template.
- Keep motion purposeful, brief, and disabled or reduced when the user requests reduced motion.
- Make loading, empty, stale, partial, and error states visible. Never present sample figures as live user data.
- Keep the dashboard preview explicitly labeled as illustrative unless it is backed by a real demo account.
- Do not add testimonials, customer counts, pricing, badges, AI sparkle effects, or trust claims without verifiable product evidence.

## 2. Website launch checklist

Status reflects the source repository at the time this document was written. A source-code check does not replace a test against the deployed domain.

| # | Launch requirement | Current CODEPULSE status / release action |
|---:|---|---|
| 1 | Privacy policy | A product-specific draft route exists at `/privacy`. **Not publication-ready:** complete operator identity, privacy contact, subprocessors, retention, jurisdictional rights, and legal review. |
| 2 | Terms of service | A draft route exists at `/terms`. **Not publication-ready:** complete operator identity, governing law, support contact, liability and other jurisdiction-specific provisions with counsel. |
| 3 | Clear primary CTA | Landing page provides Create workspace / Get started actions. Verify destination and registration flow on production. |
| 4 | FAQ | Landing page includes product-scope, GitHub access, source analysis, refresh, and private-repository answers. Keep answers aligned with implementation. |
| 5 | robots.txt | Generated from `app/robots.ts`; excludes account and workspace routes and references the sitemap. Verify deployed output. |
| 6 | sitemap.xml | Generated from `app/sitemap.ts`; currently lists only the public home because legal routes remain unreviewed drafts and are marked noindex. Add reviewed legal URLs after publication. Set `NEXT_PUBLIC_SITE_URL` to the canonical production origin. |
| 7 | Custom 404 | `app/not-found.tsx` exists. Test unknown paths on the deployed site and verify navigation links. |
| 8 | Image alternative text | The landing preview is a CSS-built illustration, not a content image. Audit every future image, chart, and icon for useful alternative text or decorative hiding. |
| 9 | Analytics | No analytics provider is configured in the inspected web package. Add only after selecting a privacy-respecting provider, defining events/retention, and reviewing consent requirements. |
| 10 | Meta titles | Root metadata and route-specific titles are configured. Verify rendered titles on each public route. |
| 11 | Meta descriptions | Root, home, privacy, and terms descriptions are configured. Add unique descriptions for any new indexable public page. |
| 12 | Social sharing | Open Graph and Twitter large-image metadata are configured, and `app/opengraph-image.tsx` generates a branded preview without fabricated product metrics. Verify the generated image on the deployed host and in social preview debuggers. |
| 13 | Favicon | `app/icon.svg` supplies a branded icon. Verify browser tabs, pinned shortcuts, and deployed response. |
| 14 | Canonical URLs | Home, privacy, and terms declare canonical paths. Configure `NEXT_PUBLIC_SITE_URL` to the one production origin and check redirects/host aliases. |
| 15 | Cookie consent | Current browser auth uses sessionStorage and no analytics cookie provider is configured. A cookie banner is not a substitute for consent logic; add consent controls if non-essential cookies or tracking are introduced. |
| 16 | Mobile version | Responsive CSS and an Expo client exist. Test actual mobile browsers/devices, keyboard behavior, touch targets, and narrow-screen overflow before launch. |
| 17 | Accessibility | Focus styles, semantic form labels, reduced-motion support, and some live status regions exist. Run keyboard-only, screen-reader, and automated accessibility audits; fix all critical issues. |
| 18 | Form tests | API authentication tests cover server registration/login behavior. Add/maintain browser-level tests for successful, invalid, throttled, and failed sign-in/registration flows. |
| 19 | Broken links | No automated link crawler is currently documented. Crawl internal/external links and test all navigation, footer, CTA, and legal links against the production build. |
| 20 | Performance | No measured production performance baseline is recorded. Run Lighthouse/Core Web Vitals on mobile and desktop; inspect bundle size, font/network requests, images, and API waterfalls. |

### Release blockers

- Do not publish the legal drafts as final until operator-specific placeholders are completed and the documents are reviewed.
- Confirm the configured production hostname and set `NEXT_PUBLIC_SITE_URL`; verify canonical, sitemap, robots, and redirects on that host.
- Verify the real deployed privacy/data flows, cookie behavior, GitHub OAuth scopes, and support contact.
- Complete mobile, accessibility, broken-link, and performance testing against the production build.

## 3. Application security checklist

Use this list for each security-sensitive change and before production release. Status labels are specific to the current codebase; **partial** means the baseline exists but does not satisfy the complete production control.

| # | Security check | Current status / required action |
|---:|---|---|
| 1 | Hide API keys and credentials | Server-side configuration is used for secrets; keep all secret values out of `NEXT_PUBLIC_*`, browser bundles, responses, and logs. |
| 2 | Check environment variables | Production API configuration validates secret strength, distinct signing keys, database type, CORS origins, and OAuth encryption/callback settings. Verify the actual hosting environment separately. |
| 3 | Check keys in Git | Repository secret scanning runs in CI. Review findings and repository history; rotate exposed credentials rather than only deleting them. |
| 4 | Protect admin routes | No separate admin console/role system is currently documented. Do not expose future admin functions until server-side role checks and audit trails exist. |
| 5 | Add authentication | Account registration/login and JWT-protected API routes exist. Review every new endpoint and page for required authentication. |
| 6 | Check user permissions | Repository operations are user/workspace-scoped and have isolation tests. Add cross-user tests for every new resource and mutation. Repository records also enforce a database-level unique key on `(user_id, github_repo_id)`; migration `0006_unique_user_repositories` removes pre-existing duplicates before adding the constraint. GitHub repository sync and App imports commit their database changes as one transaction; integrity conflicts return HTTP 409 and other persistence failures return HTTP 503 after rollback. |
| 7 | Sanitize user inputs | Pydantic request validation and bounded GitHub data handling exist. Validate all new input at the API boundary and constrain size/range/format. |
| 8 | Protect against XSS | React renders normal values as text and does not require raw HTML for current repository content. Never introduce unsafe HTML rendering; test untrusted Markdown/URLs if added. |
| 9 | Protect against SQL injection | SQLAlchemy ORM/parameterized query patterns are used. Avoid string-built SQL and review any raw SQL changes. |
| 10 | Check database rules | SQLAlchemy models and Alembic migrations define persistence. Review foreign keys, ownership constraints, indexes, least-privilege credentials, backups, and migration rollback. |
| 11 | Add rate limiting | Login, registration, refresh-token rotation, GitHub OAuth connect/callback, repository sync, GitHub App imports, repository insights, source-quality analysis, contribution analytics, and the work queue have endpoint-specific sliding-window limits. GitHub primary and secondary API throttling is translated to retryable 429 responses, preserving numeric `Retry-After` values when supplied. Redis-backed atomic shared enforcement is available when `REDIS_URL` is configured; without it, the bounded in-memory fallback remains process-local. Configure trusted proxy handling and verify deployment limits. |
| 12 | Set spend caps | No billing or metered AI provider is currently part of the declared stack. If a paid provider or usage-based integration is added, configure provider budgets, alerts, quotas, and per-user limits before enabling it. |
| 13 | Secure file uploads | No user file-upload workflow is currently documented. If introduced, validate type/content, enforce size limits, store outside executable paths, scan where appropriate, and authorize every download. |
| 14 | CSRF protection | Browser API requests use bearer tokens in sessionStorage rather than ambient auth cookies, and OAuth uses state validation. Reassess CSRF/origin protections if cookie-based authentication or cross-site mutations are introduced. |
| 15 | Check CORS settings | Explicit production HTTPS origins are validated; wildcard CORS is rejected in production. Verify the exact deployed allowlist and credential behavior. |
| 16 | Enable HTTPS | Production frontend and OAuth URLs are required to use HTTPS. Verify TLS, redirects, HSTS policy, API/database transport, and certificate renewal at the hosting boundary. |
| 17 | Add security headers | API applies nosniff, frame protection, Referrer-Policy, and Permissions-Policy. **Partial:** define and test a suitable frontend Content-Security-Policy and HSTS at the deployment boundary. |
| 18 | Secure cookies | Current browser tokens are in sessionStorage, not HttpOnly cookies. This is a known trade-off; evaluate an HttpOnly/Secure/SameSite cookie design before high-risk production use. |
| 19 | Disable debug mode | Production startup must not expose debug traces or development servers. Verify production server command, error responses, and framework debug settings in the actual deployment. |
| 20 | Check production settings | Startup validators reject weak/default secrets, identical app/JWT secrets, SQLite, wildcard CORS, and invalid/insecure OAuth configuration. Verify provider secrets, database backups, trusted proxies, logging, monitoring, and deployment access controls. |

### Additional verification scenarios

- Unauthenticated requests cannot access protected resources.
- User A cannot read, update, export, or delete User B's records.
- Invalid, expired, revoked, replayed, and subject-mismatched tokens are rejected.
- Login and registration return controlled 429 responses with `Retry-After` when throttled.
- OAuth state is single-use/time-limited and callback URLs match configured deployment origins.
- Malformed repository names, issue titles, commit messages, and URLs render safely as text.
- Database errors and GitHub API failures do not leak secrets, stack traces, SQL, or internal paths.
- Production CORS, HTTPS, headers, debug settings, and trusted proxy behavior are verified against the deployed environment.
- Backup restore and migration recovery are tested, not merely configured.
- Security and dependency workflows pass on the exact release commit.

## 4. CODEPULSE-specific implementation notes

- The landing-page dashboard preview uses illustrative sample values and is labeled as illustrative, not live account data. A real interactive demo or recorded product walkthrough is not yet documented; capture one from a verified build before relying on it as a launch demo.
- GitHub activity and collaboration metrics are bounded by API sampling and rate limits; preserve these caveats in UI, exports, and product copy.
- Source-quality metrics are heuristic and are not a security audit, full parser, or individual performance score.
- The GitHub App import and current personal OAuth flows support public repository metadata and activity. Source-quality responses report the percentage of eligible files included in the bounded sample and explicitly flag when the file limit truncates analysis; maintenance scores must be interpreted within that measured coverage. Private repository access is not available in the current implementation. GitHub App installation discovery and personal OAuth synchronization reject a full 1,000-repository pagination window rather than silently treating a truncated result as complete; reduce the installation/account scope before retrying. Personal OAuth synchronization validates every returned repository record (IDs, required metadata, URLs, and statistics) before database writes; malformed JSON, duplicate IDs, or invalid metadata return a controlled 502 and leave the previously imported repository data unchanged. Successful synchronization responses also report created, updated, and unchanged repository counts. Unchanged rows retain their existing `updated_at` value, avoiding misleading modification timestamps. The integration also records the last attempted sync time and a bounded failure diagnostic; a failed attempt does not overwrite the last successful sync timestamp, and a later successful sync clears the diagnostic.
- Browser access and refresh tokens currently use sessionStorage. Do not describe this as HttpOnly cookie storage.
- Login and registration limits are shared across API workers only when `REDIS_URL` is configured. Without Redis they remain process-local; verify the deployment setting before describing them as distributed.
- No analytics or advertising integration is currently configured in the web package. Do not claim analytics tracking or cookie consent is implemented.
- The privacy and terms routes are drafts with explicit operator placeholders. They are not launch-complete legal documents.

## 5. Pull request quality gate

Before merging a user-facing or security-sensitive change:

- [ ] The change solves a real workflow and does not introduce fake data or unsupported claims.
- [ ] Loading, empty, error, success, and partial-data states are handled where applicable.
- [ ] Layout works at mobile and desktop widths.
- [ ] Keyboard navigation, labels, focus visibility, contrast, and reduced-motion behavior are reviewed.
- [ ] Inputs are validated server-side; protected operations enforce ownership.
- [ ] Secrets and tokens remain server-side and are not logged.
- [ ] Tests cover the changed behavior and relevant failure/abuse cases.
- [ ] Documentation, environment examples, and migration notes are updated.
- [ ] CI and Security workflows pass on the commit being merged.


## Repository comparison workspace

The authenticated dashboard includes a side-by-side comparison for two connected repositories. It runs the existing bounded source-analysis endpoint for each repository, displays sample coverage and truncation, and exports current indicators to CSV. It also reads the two most recent saved source-quality snapshots per repository and shows metric deltas.

Historical deltas are descriptive rather than prescriptive: increases in lines, TODO markers, or function counts are not automatically positive or negative. The maintenance signal index remains heuristic and must not be used as a definitive quality score or a proxy for developer performance. The comparison page does not bypass repository ownership checks; each source-analysis and snapshot request is scoped to the authenticated user's repository.


## Repository activity timeline

The workspace includes a repository-scoped activity timeline at `/dashboard/activity`. It combines GitHub commits, issues, pull requests, and locally stored source-analysis snapshots into one newest-first feed. The API checks repository ownership against the authenticated user and uses the existing encrypted GitHub credential flow; credentials remain server-side.

The feed is intentionally bounded to a 90-day window, at most 50 commits, 50 issue records, 50 pull requests, 30 source-analysis snapshots, and 100 rendered events. Issues and pull requests can produce separate opened and closed or merged events, with lifecycle timestamps sourced from GitHub. GitHub's list responses do not identify the actor who performed each close/merge transition, so those events are attributed to "GitHub event" rather than the pull-request author. Commits use commit-author dates. Issue and pull-request records are sampled by recent updates and then filtered to the 90-day event window; the UI exposes sample-cap indicators and the endpoint returns methodology and sample counts. The timeline is descriptive activity history, not a productivity or code-quality score. No repository code is executed.


### Activity event inspection

Each timeline event can be selected to inspect its structured metadata without leaving the activity page. Commit details include the SHA, full commit message, author, and commit date. Issue and pull-request details include the GitHub number, title, current state where supplied, creator, and available lifecycle timestamps. Snapshot details expose the metrics stored with that local snapshot. GitHub remains the source of truth for the linked record; unavailable fields are omitted rather than inferred. The detail view is keyboard-operable, exposes its selected state, and adapts to narrow screens.


The activity timeline supports client-side 7-, 30-, and 90-day views, event-type filtering, and ascending or descending chronology within the bounded 90-day API response. These controls do not increase GitHub API usage. Repository switches and refreshes use request sequencing so a slower earlier response cannot overwrite the currently selected repository's activity.
