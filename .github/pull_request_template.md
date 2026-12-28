## Summary

Describe the user-visible or operational change and why it is needed.

## Verification

- [ ] Relevant API tests pass.
- [ ] Web unit tests, typecheck, and production build pass.
- [ ] Mobile typecheck passes when mobile code changes.
- [ ] CI and Security workflows pass on this commit.

## Product and design review

- [ ] The change solves a real user workflow and uses truthful product claims.
- [ ] No fake metrics, testimonials, customer logos, or unsupported AI claims were added.
- [ ] Layout is checked at desktop and mobile widths.
- [ ] Loading, empty, error, success, and partial-data states are handled.
- [ ] Keyboard navigation, labels, focus, contrast, and reduced-motion behavior are reviewed.
- [ ] Visual choices are intentional; avoid generic card grids, decorative gradients/glows, gratuitous shadows, and unnecessary motion.

## Security review

- [ ] Server-side validation and authorization cover every changed API operation.
- [ ] Resource ownership and cross-user access are tested.
- [ ] No secrets, tokens, or private data are exposed to browser bundles or logs.
- [ ] XSS, SQL injection, CSRF/origin, CORS, and rate-limit implications are reviewed as applicable.
- [ ] New integrations, uploads, paid APIs, or cookies have explicit permission, retention, consent, and spend controls where applicable.

## Release and documentation

- [ ] Environment variables, docs, and migrations are updated.
- [ ] Public metadata, canonical URLs, sitemap, and robots rules remain correct if routes change.
- [ ] Legal/privacy disclosures reflect actual data flows if collection or integrations change.
- [ ] Known limitations and deployment-only checks are documented.
