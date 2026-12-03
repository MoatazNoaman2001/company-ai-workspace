# dashboard

Governance dashboard (BRD FR-16): **My pending actions** (confirm or reject what the assistant prepared, FR-11)
and **My connections** (connect or disconnect accounts for the token vault, FR-17). Next.js 16, App Router.
Decisions: `docs/DECISIONS.md` D15.

```
src/app/              routes only (thin): each page renders its header at once and streams its data in
                      <Suspense> sections; loading.tsx skeletons have the same shape as the page
src/components/ui/    shadcn/ui primitives (Radix), added with the shadcn CLI; do not edit by hand
src/components/app/   app shell and shared pieces: sidebar, header, page header, stat cards, status badge,
                      data-table toolkit (search, sort, pages), skeletons, countdown, URL toasts
src/modules/
  config/             environment, validated with zod (server-only)
  auth/               Google sign-in (OIDC + PKCE + nonce), sealed session cookie, domain allowlist
  governance/         the only client of governance-api (server-only; the secret never reaches the browser)
  approvals/          queries, server actions (confirm/reject), quotation document, timeline, decision panel
  connections/        connect/disconnect, OAuth result messages, connection cards
  usage/              my usage and spend: charts (Recharts), budget, breakdowns
  admin/              overview (needs attention), audit log, vault connections, health
src/lib/              formatting helpers and the class-name helper
src/proxy.ts          redirects signed-out users to /login (fast path; pages re-check on the server)
```

UI: Tailwind CSS v4 + shadcn/ui (Nova preset, Lucide icons, Geist font), light/dark/system theme. Status is
always an icon plus a label, never color alone. Charts have hover details and a table or summary alongside.

```bash
npm run typecheck && npm run lint && npm test && npm run build
```
