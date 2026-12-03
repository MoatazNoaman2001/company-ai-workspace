# DECISIONS: what LibreChat gives us vs. what we build

Date: 2026-11-17. Based on librechat.ai docs read on this date (BRD v1.1, section 13 step 1).

**Target version:** LibreChat **v0.8.8** (latest stable, 2026-09-30). v0.8.9 is at rc1 only. Pin the image tag in `docker-compose.override.yml`; never use `latest`.

Status key: **Built-in** = use LibreChat as is. **Partial** = LibreChat covers part, we add the rest. **Ours** = we build it. **Verify** = docs unclear; confirm on the running v0.8.8 before relying on it.

## Summary

| BRD item | Status | Decision |
|---|---|---|
| FR-01 Entra ID sign-in | Built-in | OpenID with `OPENID_*` vars, `OPENID_USE_END_SESSION_ENDPOINT=true` for real sign-out |
| FR-01 Google sign-in | Built-in | `GOOGLE_CLIENT_ID/SECRET`, `registration.allowedDomains` in `librechat.yaml` (also applies to social/SSO logins) |
| FR-01 No local passwords | Built-in | `ALLOW_EMAIL_LOGIN=false`, `ALLOW_REGISTRATION=false` (Verify exact names in `.env.example`) |
| FR-02 Role mapping (Entra) | Built-in, Verify | `OPENID_ROLE_SYNC_*` (merged June 2026, should be in v0.8.8). Maps a claim to **one** LibreChat role by priority, with a fallback role. ADMIN only via `OPENID_ADMIN_ROLE` |
| FR-02 Role mapping (Google) | Ours | Google login carries no groups. Google users get the fallback role (Staff); Admin promotes them in the Admin Panel |
| FR-02 Role refresh ~15 min | Built-in | `OPENID_REUSE_TOKENS=true` with `OPENID_REUSE_MAX_SESSION_AGE_MS` (default 900000 = 15 min) |
| FR-02 Admin forces sign-out | Gap | Not documented. Workaround: revoke sessions in Entra; reuse-token refresh fails within 15 min. Ban via Admin Panel if needed (Verify) |
| FR-03 Models per role | Built-in, Verify | Admin Panel **config overrides** per role/group (endpoints and model lists). Server-side rejection of an unlisted model must be proven by go-live test 5 |
| FR-04 Per-user budget | Built-in | `balance:` block (global start/refill) + `npm run set-balance <email> <amount>` per user. No per-role balance documented |
| FR-04 Spend report | Partial | LibreChat writes every model call to the **Transactions** collection (MongoDB). governance-api reads it with a read-only Mongo user. 1,000,000 credits = $1 |
| FR-05 Multi-model, Artifacts, Agents | Built-in | Default features |
| FR-06 RAG with citations | Built-in | RAG API + pgvector from the default compose. Files stay in the owner's account. Isolation proved by go-live test 1 |
| FR-07/08/09/10 Connectors | Ours | MCP servers over `streamable-http` |
| FR-11 Approval queue | Ours (see D1) | LibreChat has in-chat **tool approval** (`endpoints.agents.toolApproval`), but MCP servers cannot verify that approval happened, and it has no risk levels, before/after view, freshness check or multi-step approval |
| FR-12 Audit: model calls | Partial | From the Transactions collection |
| FR-12 Audit: tool calls, approvals | Ours | governance-api records them |
| FR-12 LibreChat's own audit log | Built-in (admin only) | Covers grants and admin changes only (`read:audit_log`). Link it from our docs; not a replacement |
| FR-13 Connector revocation | Ours | Token vault (FR-17) |
| FR-14 Offboarding | Partial | Entra/Google blocks sign-in; we delete vault credentials (scheduled check against the identity provider, or Admin action) |
| FR-15 Chat retention | Built-in | `interface.retentionMode: all` + `generalChatRetention` (MongoDB TTL). Applies only to records saved after the change, so set it before go-live. Memories never expire |
| FR-15 File retention | Built-in, Verify | `FILE_RETENTION_SWEEP_INTERVAL_MS` exists; find the matching retention period key |
| FR-16 Admin area | Partial | LibreChat **Admin Panel** (v0.8.5+, service `admin-panel`, needs `ADMIN_PANEL_SESSION_SECRET`) handles users, roles, groups, config overrides. Our dashboard covers only spend, approvals, audit search, connector health |
| FR-16 User area | Ours | My pending actions, My connections, My usage |
| FR-17 Token vault | Ours | As in BRD; see D13 |

## Decisions that change the BRD

### D1. Approval gate stays in governance-api; LibreChat tool approval is optional
LibreChat v0.8.x can pause an agent tool call and show an Approve/Reject card in chat (`toolApproval` with globs like `mcp:erpnext:create_*`). It is tempting for the MVP self-confirm, but:
- the MCP server cannot prove the user approved (signed approvals exist only in an unmerged fork), so "no write without an approval record" could not be enforced by our code;
- the card has no before/after view, freshness check, expiry record or Phase 2 multi-approver support;
- approvals are not exported to our audit log.

**Decision:** keep the BRD design (write tool → pending request in governance-api → confirm on My pending actions). Use `toolApproval` with `deny` rules only as an extra safety net (e.g. `deny: ['mcp:*:send_*', 'mcp:*:submit_*', 'mcp:*:delete_*']`), with no `ask` rules so users don't confirm twice.

### D2. User identity key across systems
MCP servers receive the caller through header placeholders: `{{LIBRECHAT_USER_ID}}`, `{{LIBRECHAT_USER_EMAIL}}`, `{{LIBRECHAT_USER_ROLE}}` and other `{{LIBRECHAT_USER_*}}` fields. `requestHeaders` are resolved only during a real chat request.
**Decision:** governance-api keys users by **lower-cased email**, which both Entra and Google provide and `allowedDomains` restricts. It also stores the LibreChat user ID on first contact. MCP config sends `X-User-Email`, `X-User-Id` and `X-User-Role` plus the service secret (`${GOVERNANCE_SERVICE_SECRET}`). MCP servers also re-check the role in governance-api (60 s cache, FR-02); they don't trust the header role alone.

### D3. Microsoft Graph tokens: vault, not LibreChat OBO
LibreChat can hand MCP servers an Entra token (`{{LIBRECHAT_GRAPH_ACCESS_TOKEN}}`, or `obo:` token exchange). That only works while the user is in chat and only for Entra users, but governance-api executes approved actions later.
**Decision:** use the FR-17 vault for Microsoft, Google and ERPNext alike. One flow, testable, works for Google sign-in users too.

### D4. MCP network allow-list
LibreChat blocks private hosts by default. Add the MCP container hosts to `mcpSettings.allowedAddresses` (exact `host:port`).

### D5. Per-role model lists via Admin Panel, documented as config
Per-role endpoint/model overrides live in the Admin Panel database, not in git. To keep the "changelog of configuration changes" requirement, export the role profiles after each change into `config/admin-overrides/` and note it in RUNBOOK.

### D6. HTTPS on the Tailscale-only instance: `tailscale serve`, no Caddy
Entra needs an exact HTTPS redirect URI. The VPS is shared with another project whose Caddy already owns ports 80/443, so we do not add a second reverse proxy.
**Decision:** containers bind to the Tailscale IP only (LibreChat 3480, Admin Panel 3481). `tailscale serve` terminates HTTPS with the tailnet certificate on the MagicDNS name: LibreChat on `:8443`, Admin Panel on `:8444`, governance dashboard on `:8445`. `DOMAIN_CLIENT`/`DOMAIN_SERVER` use that name. This replaces Caddy in BRD section 7. Requires "HTTPS Certificates" enabled in the Tailscale admin console.

### D8. Where agents get company knowledge
- **Company documents: live connectors with the user's own permissions (main pattern).** Agents search SharePoint/OneDrive (mcp-m365) and Google Drive (mcp-google) at question time with the asking user's delegated token. Results are limited to files that user can already open, always current, never copied. FR-07/FR-08.
- **Upload (FR-06): only for a user's own, one-off files**, stored privately per user in LibreChat RAG.
- **Folder sync (Phase 2 department assistants): only for folders everyone may read** (e.g. "Company Policies"), indexed by a sync job, never uploaded by hand. Not used for restricted content, because copying permissions into an index is where leaks happen.

### D9. File search: agent File Search, not chat attachments
Verified 2026-11-17: in v0.8.8 the chat paperclip sends files to the model directly ("Upload to Provider"). Groq models accept only text, so a PDF returns 400 and the PDF stays in the conversation history, breaking every later turn. Files must be added in the agent's **File Search** tool, which sends them to the RAG API. Pipeline proven: Gemini `gemini-embedding-001` (3072 dims) → pgvector → `/query` → only matching chunks reach the model, with a source citation.
- 3072-dim vectors run without an ANN index (pgvector HNSW/IVFFlat cap at 2000 dims). Fine at demo scale; for large corpora switch to a smaller output dimension.
- Users get file search through prepared agents (e.g. "Company Docs"), so they never choose between upload modes.

### D10. Read-only connectors use LibreChat's per-user MCP OAuth; the token vault comes with write actions
`mcp-google` (Drive search/read) is the first connector, brought forward from Week 3 (D8). LibreChat v0.8.8 runs the OAuth flow per user (`mcpServers.<name>.oauth`), stores the user's tokens encrypted (`encryptV2`) and sends the access token as `Authorization: Bearer` on each call. The MCP server is stateless: it calls Drive with that token and stores nothing.
- This refines D3. Read tools act only while the user is in chat, so LibreChat's own token store is enough. The governance-api vault (FR-17) is still needed for **write** actions executed later, after approval (Gmail drafts, ERPNext). It arrives with governance-api in Week 2.
- Guard on every request: shared `X-Service-Secret` (403 without it) and a user Bearer token (401 + `WWW-Authenticate` without it, which starts the OAuth flow). Internal network only, no published port, read-only container, all capabilities dropped.
- Scope `drive.readonly`. Google OAuth redirect URI: `DOMAIN_SERVER/api/mcp/google-workspace/oauth/callback`.
- 403 and 404 from Drive return the same message, so the tool never confirms that a file the user cannot open exists.
- One JSON log line per tool call (user, tool, parameter summary, outcome, duration; never tokens or contents) until governance-api's audit log exists.

### D11. Custom services on NestJS 12
All custom services (governance-api, MCP connectors, later the dashboard's API side) use **NestJS 12**, scaffolded with the Nest CLI (`nest new`, `nest g module|controller|service|guard|filter`): ESM, Vitest, oxlint.
- Cross-cutting rules are Nest primitives: `ServiceAuthGuard` (`@Callers`, `@AdminOnly`, `@CurrentActor`) in governance-api, `CallerGuard` in MCP servers, a global `AllExceptionsFilter` (one error shape, no internals leaked), JSON logger.
- Infrastructure is injected through tokens (`APP_CONFIG`, `DB`, `CLOCK`, `HANDLERS`, `DRIVE_FETCH`), so e2e tests run the real `AppModule` with only infrastructure swapped (PGlite for Postgres, a mock for Google).
- Data access is plain `pg` with forward-only SQL migrations, so the database enforces invariants itself (append-only audit trigger, CHECK constraints). No ORM for now.
- MCP endpoints host the official MCP SDK inside a Nest controller (stateless Streamable HTTP).

### D12. ERPNext connector: ERPNext is the OAuth server, each call runs as the user
ERPNext v16 (Frappe) has a built-in OAuth 2 provider, and its REST API accepts the resulting Bearer token as that user. So `mcp-erpnext` works exactly like `mcp-google` (D10): the user clicks **Connect** once, signs in to ERPNext, LibreChat stores the token encrypted and sends it on each call. ERPNext's own roles and User Permissions decide every answer (FR-09). No shared admin key or service account exists.
- OAuth client "LibreChat" is registered in ERPNext by `scripts/seed-erpnext.sh` from `ERP_OAUTH_CLIENT_ID/SECRET` in the server `.env`. Redirect: `DOMAIN_SERVER/api/mcp/erpnext/oauth/callback`, scope `all openid`, `client_secret_post`, consent screen on.
- Browser sign-in uses `ERP_PUBLIC_URL` (Tailscale HTTPS, :8446). LibreChat's server exchanges the code over the internal network (`http://erpnext:8080`). TLS ends at `tailscale serve`, so ERPNext sees `http`. The backend sets `OAUTHLIB_INSECURE_TRANSPORT=1`, because outside traffic is always HTTPS and the `http` leg never leaves the host.
- **Identity rule:** before each tool call `mcp-erpnext` asks ERPNext who the token belongs to. If that email is not the LibreChat user's email, it refuses (`ERP_REQUIRE_MATCHING_EMAIL=true`, the production setting). The demo server sets `false`, so one real Google account can connect as a fictional employee (e.g. Rana) to show per-user permissions. Both emails are written to the audit log either way.
- Read-only tools: `erp_list_sales_orders`, `erp_get_sales_order`, `erp_low_stock` (available = on hand − reserved, below the warehouse reorder level, the rule in the procurement doc), `erp_customer_balance` (unpaid + overdue invoices + unbilled open orders vs credit limit), `erp_list_invoices`. Writes such as a draft quotation will go through governance-api approvals.
- A permission error from ERPNext is shown as such ("ERPNext says you do not have permission to read Sales Invoices"). Unlike Drive, this reveals nothing about a specific record; it names a document type.

### D13. Token vault (FR-17): governance-api's own ERPNext connection, for actions run after approval
An approved action runs later (minutes or hours after the chat), in governance-api, not in the chat. LibreChat's stored token (D10, D12) is not available there and expires in an hour. So governance-api keeps its own copy of each user's ERPNext credentials: the FR-17 vault.
- **Separate OAuth client** in ERPNext ("Company AI approvals", `GOV_ERP_CLIENT_ID/SECRET`), registered by `seed-erpnext.sh`. The user connects it once from the dashboard's **My connections** page (`DASHBOARD_URL/connections/erpnext/callback`). Reads keep using LibreChat's connection, so a user connects ERPNext twice: once for reading in chat, once for approved writes. Disconnecting one does not affect the other.
- Flow: authorization code + **PKCE S256** + `client_secret_post`. The `state` is random, stored only as a SHA-256 hash, single use, bound to the user who clicked Connect, valid 10 minutes.
- Storage: AES-256-GCM, random 12-byte IV per record, key version per record. The associated data is `(user, connector)`, so a ciphertext copied to another user's row does not decrypt. Keys live in `secrets/vault-keys` on the server (a Docker secret, one `version:base64` line per key, created by `deploy.sh`), never in the database, `.env` or git. Rotation: add a higher version line; new writes and refreshes use it; remove the old line when no row uses it.
- Use: only in-process action handlers call `getAccessToken()`. No HTTP route returns a token; MCP servers never see vault credentials. The token is refreshed when less than 2 minutes remain; the row is locked during refresh so parallel actions cannot spend the same refresh token. A refused refresh deletes the row and asks the user to connect again.
- Identity rule (D12) applies at connect time: with `ERP_REQUIRE_MATCHING_EMAIL=true` an ERPNext account other than the user's email is refused and its tokens revoked.
- Disconnect (FR-13) and Admin offboarding (FR-14) delete the row at once, then revoke the refresh and access tokens at ERPNext (best effort). Known ERPNext limit: when it rotates a refresh token on refresh it does not revoke the old one, so an older refresh token stays valid in ERPNext until revoked there; it is gone from our side.
- Audit kind `connection`: connected, connect_refused, disconnected, connection_expired, connection_unreadable. Never tokens.
- If `secrets/vault-keys` is lost, nothing leaks; stored connections become unreadable, are deleted on next use, and users connect again. Back the file up with the server backups (Week 3).

### D14. First write action: `erpnext/create_quotation` (FR-11 self-confirm, end to end)
`erp_create_quotation` in mcp-erpnext never writes. It reads as the user (customer, tier, items, list prices), applies the default discount, and asks governance-api to queue the request. The user confirms on the dashboard; governance-api then creates a **Draft** quotation in ERPNext with the user's vaulted token (D13), so ERPNext's own permissions apply again at write time.
- **The pricing policy (SAL-POL-002) is code**, in governance-api `actions/erpnext/pricing.ts`. governance-api recomputes the totals from the payload lines and never trusts a total sent by the caller:
  - **Low** risk (self-confirm): every line discount within the allowance (volume + tier, max 12%) and net ≤ `MVP_SELF_CONFIRM_LIMIT` (50,000 EGP, rule 7).
  - **Medium:** a discount above the allowance (Sales Director) or net above 50,000 (department approver).
  - **High:** net above 250,000 (Finance too).
  - In the MVP, medium and high are refused with the policy reason (Phase 2 approvers). mcp-erpnext keeps a copy of the rules only to preview and to fill in the default discount.
- **Prices come from ERPNext's own pricing method** (`erpnext.stock.get_item_details.get_item_details`, the call its quotation form makes), never from the Item Price list: in ERPNext only Sales Master Managers may read Item Price, and the live test showed a Sales User gets 403. So both services price exactly as ERPNext would for that user.
- **Freshness:** the version is `tier + list price per item`, computed by governance-api from the payload. At confirm time it is read again from ERPNext as the user. If a price or the customer's tier changed, the request becomes `stale` and nothing is created.
- **Confirming without a vault connection** answers `not_connected` and the request **stays pending** (handler `ready()` hook), so the user connects and confirms again.
- The quotation is created with the confirmed lines (price list rate, discount, rate), VAT 14% on net (`ERP_VAT_ACCOUNT`), rounded totals off. The result has the quotation name, totals, a link, and `matchesConfirmed` (ERPNext's total equals what the user confirmed).
- Known limit: if ERPNext creates the quotation but the response is lost, the request is marked `failed` although the draft exists. It is a draft, nothing is submitted, so the user can find and delete it.

### D15. Governance dashboard (FR-16): Next.js, server-only access to governance-api
`services/dashboard`, Next.js 16 (App Router), at `DASHBOARD_URL` (Tailscale :8445). User area: **My pending actions** (FR-11) and **My connections** (FR-17). My usage comes later.
- **Admin area** (`/admin`), on a 404 for non-admins (`requireAdmin()` in the layout, every page and every server action, then `@AdminOnly` in governance-api):
  - **Overview:** approvals by status over 30 days, tool calls per connector over 7 days, active users, vault connections.
  - **All approvals:** an Admin can reject a pending request with a reason; only the requester can confirm.
  - **Audit log:** filter by user, connector, kind and Cairo days; CSV export of up to 5,000 rows, with spreadsheet-formula cells neutralised by governance-api.
  - **Connections:** revoke one user's connector (FR-13) or offboard a user (FR-14). Tokens are never shown.
  - **Health:** governance-api checks the database, LibreChat, both MCP servers and ERPNext from inside the network, with generic failure reasons (no internal addresses).
  - Spend per user and model (FR-04) arrives with the usage work.
- **Clean module layout:** `src/app` holds only thin route files. Features live in `src/modules/<feature>`: `approvals` and `connections`, each with `api.ts` (server-only queries), `actions.ts` (server actions) and `ui/`. Shared infrastructure lives in `modules/config`, `modules/auth` and `modules/governance`. Generic pieces live in `src/shared`.
- **Sign-in:** Google OIDC with `openid-client`: authorization code + PKCE + state + nonce, ID token verified. It uses the same Google OAuth client as LibreChat, which needs the extra redirect URI `DASHBOARD_URL/auth/callback`. Only verified emails in `ALLOWED_EMAIL_DOMAINS` may sign in (FR-01, same list as LibreChat). Entra is added when it exists.
- **Session:** an encrypted, authenticated cookie (JWE `dir`/A256GCM, key from `DASHBOARD_SESSION_SECRET`), `__Host-`, HttpOnly, Secure, SameSite=Lax, 8 hours, with no server-side session store. Each sealed value carries its purpose, so a login cookie cannot be used as a session.
- **Server-side checks (FR-16 AC):** `proxy.ts` only sends signed-out browsers to `/login`. Every page and server action decrypts the cookie again on the server (`requireUser`). Admin status comes from governance-api `GET /v1/me` (`ADMIN_EMAILS`), the single source of truth.
- **The browser never talks to governance-api.** `modules/governance/client.ts` (server-only) adds the dashboard's service secret and `X-Actor-Email`. governance-api decides what the user may see and do: requests are listed with `requester=me` even for Admins, and only the requester can confirm.
- **What you confirm is what runs.** The confirm page shows `after`, which governance-api computes from the validated payload (handler `preview()`), never the connector's own numbers.
- **CSRF:** Next.js server actions only accept same-origin POSTs; sign-in and connect use `state` (plus PKCE). Return paths (`?next=`) must be same-site paths. Messages after a connect are fixed codes, never text from the URL.
- **Container:** standalone build, read-only filesystem, non-root, all capabilities dropped, security headers (no framing, nosniff, `no-store`).
- **UI (redesign 2026-12-03):** Tailwind CSS v4 and shadcn/ui (Radix primitives, added with the shadcn CLI), with a sidebar shell, breadcrumbs and light/dark mode.
  - **Loading:** every page renders its header immediately and streams each data section through `<Suspense>`, with a skeleton of the same shape. Route-level `loading.tsx` skeletons cover navigation, and sidebar links show a spinner while their page loads.
  - **Feedback:** filters and period changes keep the old content visible during the transition. Actions confirm through dialogs and report through toasts.
  - Dependencies are installed with npm `before=` in `.npmrc`, so every package version is at least two weeks old.

### D16. Spend and usage (FR-04, FR-12 model calls): copied from LibreChat's own accounting
LibreChat already prices every model call for its per-user budget: one `transactions` document per prompt or completion charge, with user, model, tokens and credits (1,000,000 credits = $1 at the model's list price). We read that instead of counting tokens a second time.
- governance-api copies the charges into its own Postgres table `model_usage` every `USAGE_SYNC_INTERVAL_MS` (60 s) and before each read. The copy is incremental by Mongo `_id` and idempotent (`source_id` primary key, `ON CONFLICT DO NOTHING`). Like the audit log, the table is **append-only** (trigger). This table is the FR-12 record of model calls: user, model, tokens, cost.
- Only `prompt` and `completion` charges are copied; refills are not spend. LibreChat is read with `find()` only. Its MongoDB runs `--noauth` on the internal network, so "read only" is enforced by code, not by a database user. A read-only Mongo user comes with Week 3 hardening.
- If LibreChat's database is unreachable, the pages answer from the copy and show when it was last updated.
- **My usage** (every user): replies, tokens, estimated cost, budget left with the refill amount and date (read live from LibreChat `balances`), cost per Cairo day, and a breakdown by model. **Admin → Spend:** the same for everyone, by user and by model. Both offer 7, 30 or 90 days.
- **Honest numbers:** "estimated cost" is list price, which is what the budget counts. The demo runs on the Groq and Gemini free tiers, so the real bill is $0, and the pages say so.
- Chart: one series (cost per day) in one hue, a slot for every day, hover and focus tooltips, and a table view of the same numbers.

### D7. CI/CD
GitHub Actions validates on every push and PR (compose config, YAML, shellcheck, no tracked secrets). On `main` it uploads `deploy/` and `scripts/` to `/opt/company-ai` over SSH with a dedicated deploy key and runs `deploy.sh`. Secrets are generated on the server (`bootstrap-env.sh`) and never pass through GitHub. Images are pinned: LibreChat `v0.8.8`, Admin Panel `1.0.0`, RAG API `v0.9.0`.

## Check on the running v0.8.8 (Week 1, first day)

1. ~~`OPENID_ROLE_SYNC_*` exists~~ Confirmed in v0.8.8 `.env.example`: `OPENID_ROLE_SYNC_ENABLED`, `_API_ENABLED`, `_SOURCE`, `_CLAIM`, `_ROLE_PRIORITY`, `_FALLBACK_ROLE`. Also confirmed: `ALLOW_EMAIL_LOGIN`, `ALLOW_SOCIAL_REGISTRATION`, `toolApproval`, `retentionMode: all` (covers files too), `generalChatRetention` in hours.
2. Admin Panel config overrides can restrict models per role, and the API rejects a non-listed model (go-live test 5).
3. Balance can be overridden per role/group in the Admin Panel; otherwise per-user `set-balance` only.
4. Exact names: `ALLOW_EMAIL_LOGIN`, `ALLOW_SOCIAL_REGISTRATION`, file retention period key, `generalChatRetention` unit.
5. Which `{{LIBRECHAT_USER_*}}` fields are available (email, role, openidId).
6. Whether an Admin can end another user's session or ban them.
7. Transactions collection field names (user, model, tokenType, rawAmount, tokenValue, rate, conversationId, createdAt).

## Sources

- MCP servers: https://www.librechat.ai/docs/configuration/librechat_yaml/object_structure/mcp_servers
- Agents / toolApproval: https://www.librechat.ai/docs/configuration/librechat_yaml/object_structure/agents
- Admin Panel: https://www.librechat.ai/docs/configuration/admin_panel and https://www.librechat.ai/docs/features/admin_panel
- Access Control: https://www.librechat.ai/docs/configuration/access_control
- Entra ID: https://www.librechat.ai/docs/configuration/authentication/OAuth2-OIDC/azure
- Token reuse: https://www.librechat.ai/docs/configuration/authentication/OAuth2-OIDC/token-reuse
- OpenID role sync PR #13415: https://github.com/danny-avila/LibreChat/pull/13415
- Google: https://www.librechat.ai/docs/configuration/authentication/OAuth2-OIDC/google
- Registration / allowedDomains: https://www.librechat.ai/docs/configuration/librechat_yaml/object_structure/registration
- Balance: https://www.librechat.ai/docs/configuration/librechat_yaml/object_structure/balance
- Token usage / Transactions: https://www.librechat.ai/docs/configuration/token_usage
- Data retention: https://www.librechat.ai/docs/configuration/data_retention
- Model specs: https://www.librechat.ai/docs/configuration/librechat_yaml/object_structure/model_specs
- RAG API: https://www.librechat.ai/docs/features/rag_api
- Docker: https://www.librechat.ai/docs/local/docker
- Changelog: https://www.librechat.ai/changelog
