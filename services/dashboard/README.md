# dashboard

Governance dashboard (BRD FR-16): **My pending actions** (confirm or reject what the assistant prepared, FR-11)
and **My connections** (connect or disconnect accounts for the token vault, FR-17). Next.js 16, App Router.
Decisions: `docs/DECISIONS.md` D15.

```
src/app/          routes only (thin): pages, auth routes, OAuth callback, /health
src/modules/
  config/         environment, validated with zod (server-only)
  auth/           Google sign-in (OIDC + PKCE + nonce), sealed session cookie, domain allowlist
  governance/     the only client of governance-api (server-only; the secret never reaches the browser)
  approvals/      queries, server actions (confirm/reject), UI
  connections/    queries, server actions (connect/disconnect), OAuth messages, UI
src/shared/       UI building blocks, formatting
src/proxy.ts      redirects signed-out users to /login (fast path; pages re-check on the server)
```

```bash
npm run typecheck && npm run lint && npm test && npm run build
```
