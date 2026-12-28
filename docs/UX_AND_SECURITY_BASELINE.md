# CODEPULSE UX and Security Baseline

This document translates the supplied SaaS UX and security references into a practical, product-specific implementation baseline. It is not a claim that every pattern is already implemented.

## Product principles

- Prefer source-backed engineering signals over fabricated productivity scores.
- Make every loading, empty, success, and failure state explicit.
- Preserve user work when a request fails; never show a success state before the server confirms it.
- Keep GitHub installation tokens, OAuth secrets, JWT secrets, and database credentials on the server.
- Make destructive actions explicit and recoverable where possible.
- Keep web and mobile experiences responsive and accessible.

## UX pattern adoption

| Pattern | CODEPULSE application | Adoption rule |
|---|---|---|
| Optimistic updates | Future repository labels, saved filters, and preferences | Use only for reversible mutations; rollback on API failure. Do not optimistically claim imports succeeded. |
| Skeleton loaders | Initial dashboard workspace load | Accessible loading skeleton with responsive metric/list placeholders and reduced-motion support. |
| Command palette | Global quick navigation | Available with the visible Quick navigation control and Ctrl/Cmd+K. |
| Persistent navigation | Dashboard and integration settings | Shared responsive workspace sidebar keeps primary destinations reachable. |
| Loading and empty states | Workspace, repository list, activity, quality panels | Explain what is loading or why there is no data, with a useful next action. |
| Autosave | Future editable preferences and saved views | Debounce writes, show saved/saving/error state, and never autosave credentials. |
| Debouncing | Future repository and issue search | Debounce network requests; cancel or ignore stale responses. |
| Throttling | Future live refresh and telemetry | Bound request frequency and expose the last successful refresh time. |
| Smart validation | Registration, login, repository import | Validate on the server regardless of client-side checks; preserve entered non-secret fields on recoverable errors. |
| Bulk actions | GitHub App repository import | Select individual or filtered visible rows, show selection count, and enforce the 100-item import cap. |
| Reusable tables | GitHub App repository picker and imported repository list | Shared repository table supports local filtering, sortable name/stars/forks, optional selection, and empty states. Pagination is deferred until the API exposes paginated repository results. |
| Advanced filtering | Future work queue | Filters must map to supported API query parameters and be reflected in the URL when shareable. |
| Keyboard shortcuts | Command palette | Keep shortcuts discoverable and avoid hijacking typing in form fields. |
| Tier indicators | Not currently applicable | Do not display plan badges until real entitlement and billing data exist. |
| Onboarding capture | Workspace setup | Ask only for information needed to connect a repository; avoid fake setup steps. |
| Referral pages | Not currently applicable | Defer until a real referral program and attribution backend exist. |
| Custom 404 | Application routing | Provide a branded not-found page with safe links to Home and Dashboard. |
| Mobile layout | Web and Expo clients | Test narrow widths, touch targets, overflow, and navigation on real devices. |
| Destructive-action protection | Disconnect and future delete actions | Explain impact, require confirmation, and distinguish local sign-out from remote disconnect. |
| Graceful error recovery | Dashboard insights, contribution analytics, repository work queue, and imports | Preserve already-loaded dashboard results on refresh failures; expose retry actions for insights, contribution analytics, and work queue. Never claim an import succeeded before the API confirms it. |
| Repository activity search | Dashboard recent activity | Filter visible commit, pull-request and issue entries by message/title, author, state, SHA or number; memoize each filtered list and clear the filter without another API request. Node's built-in test runner covers filter behavior. |
| Authenticated profile | `/profile` and workspace navigation | Display-name edits persist through authenticated `PATCH /auth/me`; email remains read-only pending verification. |

## Security review checklist

Run this checklist for each feature and before production releases.

### Secrets and configuration
- [ ] Keep secrets in deployment environment variables or a managed secret store; never in source, browser bundles, logs, screenshots, or client-visible API responses.
- [ ] Validate required production configuration at startup.
- [ ] Use distinct high-entropy values for application signing, JWT signing, and token encryption.
- [ ] Keep `.env`, private keys, access tokens, refresh tokens, and credential exports out of Git.
- [ ] Rotate any credential that may have been exposed; deleting it from the latest commit is not sufficient.

### Authentication and authorization
- [ ] Hash passwords with Argon2 and verify authentication failure paths.
- [ ] Enforce authorization on every protected API route, not only by hiding UI controls.
- [ ] Scope repository records and all repository operations to the authenticated workspace owner.
- [ ] Validate OAuth state and callback behavior; use least-privilege GitHub permissions.
- [ ] Keep GitHub App installation tokens server-side, short-lived, and out of logs and persistent storage.
- [ ] Use secure, HttpOnly, SameSite cookies for production browser sessions where the deployment architecture supports them; review the current browser token-storage model before public launch.
- [ ] Rate-limit login, registration, refresh, OAuth initiation/callback, and expensive repository analysis endpoints.

### Input and browser security
- [ ] Validate request bodies, path identifiers, query parameters, and imported GitHub metadata at the API boundary.
- [ ] Render untrusted repository names, descriptions, commit messages, and issue titles as text; do not inject them as HTML.
- [ ] Configure exact production CORS origins; do not use wildcard origins with credentials.
- [ ] Set appropriate security headers, including Content-Security-Policy, X-Content-Type-Options, Referrer-Policy, and frame protections.
- [ ] Avoid exposing stack traces, debug endpoints, internal paths, or secrets in production errors.

### Data and dependency security
- [ ] Use parameterized ORM/database operations and least-privilege database credentials.
- [ ] Require TLS for production API, database, and GitHub communication.
- [ ] Keep dependencies pinned or lockfile-controlled and review high/critical advisories before release.
- [x] Run repository-history secret scanning in CI and dependency-review checks on pull requests; investigate findings rather than suppressing them blindly. Weekly Dependabot updates are enabled for API, web, mobile, and GitHub Actions dependencies.
- [ ] Review uploaded/imported content as untrusted input and bound file sizes, pagination, and analysis work.

### Operational verification
- [ ] Run API tests, web typecheck/build, and mobile typecheck.
- [ ] Test unauthenticated access, cross-user repository access, invalid IDs, expired sessions, and rate-limit behavior.
- [ ] Verify production CORS, HTTPS, cookie flags, headers, and debug settings against the deployed environment.
- [ ] Confirm backups, migration/rollback procedures, and security incident credential-rotation steps.
- [ ] Re-run this review after auth, integrations, database, or deployment changes.

## Current known boundaries

- CODEPULSE source-quality indicators are static maintainability signals, not a vulnerability scanner or full security audit.
- Public-repository anonymous GitHub reads are subject to GitHub's unauthenticated rate limits.
- GitHub App import is read-only and public-repository-only in the current implementation.
- Tier-based UI, referral workflows, autosave, live throttled telemetry, and advanced server-backed work-queue filtering are deliberately deferred until there is a real product/API requirement.
- Production security posture cannot be certified from source code alone; deployment configuration and runtime behavior must also be tested.

## Inspiration and attribution

The following creator references informed the checklist concepts. The implementation and wording in this repository are independently adapted to CODEPULSE's scope; no source video's transcript or graphic has been copied verbatim.

- @buildinghappi — code cleanup and maintainability review after feature work.
- @sohail_systems — SaaS interaction-pattern checklist.
- @desidevstudio — planning artifacts: PRD, technical requirements, app flow, UI/UX brief, backend schema, and implementation plan.
- @krishanu.builds — application security review checklist.
- The supplied tool-stack and solo-founder tool graphics did not show a creator handle, so no attribution is asserted for those captures.

## Design and release quality gate

Use [Launch Readiness](LAUNCH_READINESS.md) for the product-specific visual anti-pattern review, the 20-point website launch checklist, the 20-point security checklist, and the pull-request quality gate. That document distinguishes implemented controls from partial controls and deployment-only verification; it must be kept current as the product changes.
