# RUNBOOK

Operating the Company AI Workspace. Server facts and the reasons behind each choice are in [DECISIONS.md](DECISIONS.md).

| Item | Value |
|---|---|
| Server | Ubuntu 24.04 VPS, shared with another project (never touch `ee-*`, `lead-demo-*`, `/opt/eagleseye`) |
| App directory | `/opt/company-ai` (compose project `company-ai`) |
| LibreChat | `https://<host>.<tailnet>.ts.net:8443` (tailnet only) |
| Admin Panel | `https://<host>.<tailnet>.ts.net:8444` (tailnet only) |
| Container ports | bound to the Tailscale IP only: 3480 (LibreChat), 3481 (Admin Panel) |
| Secrets | `/opt/company-ai/.env` on the server only (mode 600, owner uid 1000) |

---

## 1. Deploy

Normal path: **push to `main`**. GitHub Actions validates (compose config, YAML, shellcheck, no tracked secrets), uploads `deploy/` and `scripts/` to `/opt/company-ai`, and runs `deploy.sh`.

`deploy.sh` pulls pinned images, starts the stack, restarts app containers if `.env` or `librechat.yaml` changed, waits for LibreChat to be healthy, and fails if LibreChat rejected `librechat.yaml`.

Manual deploy on the server (same script):

```bash
bash /opt/company-ai/deploy.sh
```

Check state:

```bash
cd /opt/company-ai
docker compose ps
docker compose logs --since 15m api
```

## 2. Change configuration

| What | Where | How it takes effect |
|---|---|---|
| Models, retention, budgets, MCP servers, tool rules | `deploy/librechat.yaml` in git | push to `main` |
| Secrets, API keys, sign-in settings | `/opt/company-ai/.env` on the server | **not in git, not managed by CI** |

**Rule: after editing `.env` by hand, run `bash /opt/company-ai/deploy.sh`.** The file is read only when containers start; until then nothing changes. (Seen 2026-11-17: Google button missing until restart.)

**Rule: when `deploy/.env.example` gains a variable, add it to the server `.env` by hand.** CI never overwrites the server `.env`.

Edit the server `.env` safely:

```bash
cd /opt/company-ai
cp .env ".env.bak-$(date +%s)" && chmod 600 .env.bak-* && chown 1000:1000 .env.bak-*
nano .env
bash deploy.sh
```

Never `source .env` in a shell: values such as `SESSION_EXPIRY=1000 * 60 * 15` are not shell-safe. Read single values with `grep '^NAME=' .env | cut -d= -f2-`.

## 3. First install on a new server

```bash
# 1. Tailscale admin console > DNS: MagicDNS on, HTTPS Certificates on.
# 2. Let CI upload the files once (push to main, or copy deploy/* and scripts/* to /opt/company-ai).
cd /opt/company-ai
bash bootstrap-env.sh          # creates .env with generated secrets (refuses if .env exists)
nano .env                      # BIND_IP=<tailscale ip>, DOMAIN_*, ADMIN_PANEL_URL, API keys, SSO ids
bash deploy.sh
bash tailscale-serve.sh        # HTTPS on :8443 / :8444, persists across reboots
```

Then bootstrap the first admin (section 4).

## 4. Admin accounts

Production is **SSO only** (`ALLOW_EMAIL_LOGIN=false`). The first admin is created once with a password, then moved to SSO.

```bash
cd /opt/company-ai
# a) temporarily allow email login: ALLOW_EMAIL_LOGIN=true in .env, then
bash deploy.sh
# b) create the user. --email-verified=true is required, otherwise the script waits for input forever.
docker exec company-ai-api node config/create-user.js admin@example.com "Full Name" username "$(openssl rand -base64 18)" --email-verified=true
# The first user on the instance becomes ADMIN.
```

**Moving a password account to SSO.** LibreChat refuses an SSO login for an email that already exists with another provider (log: `already exists with provider local`). This is deliberate: it stops account takeover through a different login method. Switch the account explicitly:

```bash
docker exec company-ai-mongodb mongosh --quiet LibreChat --eval '
  db.users.updateOne({email:"admin@example.com", provider:"local"}, {$set:{provider:"google"}, $unset:{password:1}})'
# provider: "google" or "openid" (Entra)
```

Then set `ALLOW_EMAIL_LOGIN=false` and run `deploy.sh`. Check: `curl -s https://<host>:8443/api/config` shows `"emailLoginEnabled":false`, and a password login returns 403.

List users:

```bash
docker exec company-ai-mongodb mongosh --quiet LibreChat --eval 'printjson(db.users.find({},{email:1,provider:1,role:1,_id:0}).toArray())'
```

**Break-glass (SSO provider down):** SSH to the server, set `ALLOW_EMAIL_LOGIN=true`, create a temporary admin as above, fix the problem, delete the temporary user, set `ALLOW_EMAIL_LOGIN=false`, `deploy.sh`. Record it in the change log.

## 5. Sign-in providers

**Google** (Google Cloud project `company-ai-workspace`, Google Auth Platform):
- Consent screen in **Testing**: only listed test users can sign in. Add users under Audience > Test users.
- Web client redirect URIs: `https://<host>:8443/oauth/google/callback` and `https://<host>:8443/api/admin/oauth/google/callback`.
- `.env`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOW_SOCIAL_LOGIN=true`, `ALLOW_SOCIAL_REGISTRATION=true`.
- `librechat.yaml`: `registration.allowedDomains` limits which email domains may sign in at all.

**Entra ID:** pending (needs an Azure tenant). Settings are prepared in `.env.example` (`OPENID_*`, role sync).

## 6. Models

| Provider | Where configured | Notes |
|---|---|---|
| Groq | `librechat.yaml` custom endpoint, key `GROQ_API_KEY` | explicit model list, `fetch: false` |
| Google Gemini | `ENDPOINTS` includes `google`, `GOOGLE_KEY`, `GOOGLE_MODELS` | free tier; Pro models are paid-only (429). Free tier can return 503 "high demand": retry or use flash-lite |
| Anthropic / OpenAI | `ANTHROPIC_API_KEY` / `OPENAI_API_KEY`, `*_MODELS` | hidden until a key is set |

**Add a model:** add it to the provider's list (`*_MODELS` in `.env`, or `models.default` in `librechat.yaml` for custom endpoints), deploy, then confirm it answers. Only listed models appear.

Free-tier keys: prompts may be used by the provider. Demo data only.

## 7. File search (RAG)

- Embeddings: Gemini `gemini-embedding-001` via the RAG API (`EMBEDDINGS_PROVIDER=google_genai`, reads `GOOGLE_KEY`). Vectors in pgvector (`company-ai-vectordb`).
- **Files must be added in an agent's File Search tool** (Agent Builder > Tools > File Search > upload). The chat paperclip sends the raw file to the model ("Upload to Provider"); Groq rejects PDFs with a 400, and the file then stays in that conversation and breaks every later reply. Fix for a user: start a new chat.
- Company documents should come from Drive/SharePoint connectors, not uploads (DECISIONS D8).

Verify ingestion:

```bash
cd /opt/company-ai
docker compose logs --since 1h rag_api | grep -E 'Ingestion completed|/query'
docker exec company-ai-mongodb mongosh --quiet LibreChat --eval 'printjson(db.files.find({embedded:true},{filename:1,context:1,_id:0}).toArray())'
```

## 8. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Change in `.env` has no effect | containers not restarted | `bash deploy.sh` |
| Google login: "Authentication failed" | email exists with another provider | section 4, move account to SSO |
| No "Continue with Google" button, only "OR" | `GOOGLE_CLIENT_SECRET` empty or not restarted | fill it, `deploy.sh`; `/api/config` must show `googleLoginEnabled: true` |
| Model error 400 mentioning `document` / `file` content type | PDF sent to a text-only model | section 7; new chat |
| Gemini 503 "high demand" | free-tier capacity | retry, or flash-lite |
| `create-user` hangs | waiting for "Email verified?" prompt | pass `--email-verified=true` |
| `rag_api` restarting | missing embeddings key | check `GOOGLE_KEY` / `EMBEDDINGS_PROVIDER` |
| `[schedules] scheduler NOT started` | multi-replica guard | `SCHEDULES_SINGLE_PROCESS=true` (single replica) |
| `tailscale serve` HTTPS fails from the server itself | server does not use MagicDNS for its own name | test with `curl --resolve <host>:8443:<tailscale ip>` or from another tailnet device |

## 9. Connectors (MCP)

`google-workspace` (service `mcp-google`): Drive search/read as the signed-in user, read-only.
- Google Cloud: Drive API enabled; scope `https://www.googleapis.com/auth/drive.readonly` under Data Access; redirect URI `https://<host>:8443/api/mcp/google-workspace/oauth/callback` on the same Web client.
- A user connects once from the chat's MCP selector. LibreChat stores the access and refresh tokens encrypted (`tokens` collection, `mcp:google-workspace*`), so no hourly re-consent.
- Audit trail: one JSON line per tool call (user, tool, parameter summary, outcome, ms), never contents or tokens:

```bash
docker compose -f /opt/company-ai/compose.yaml logs --since 1d mcp-google | grep tool_call
```

- A user disconnects from the MCP selector. Admin revocation and the governance audit log come with governance-api (Week 2).

`erpnext` (service `mcp-erpnext`): sales orders, invoices, customer balance and low stock as the signed-in ERPNext user, read-only (D12).
- A user connects once from the MCP selector. The ERPNext sign-in and consent page opens at `ERP_PUBLIC_URL`; after that, every answer uses that user's ERPNext permissions.
- The OAuth client is (re)registered by `bash scripts/seed-erpnext.sh` (values from the server `.env`). If you change `DOMAIN_SERVER` or rotate `ERP_OAUTH_CLIENT_SECRET`, re-run it, then `deploy.sh`.
- Demo: connect as `rana.fathy@deltapv.example` (or another demo user) with `ERP_DEMO_USER_PASSWORD` from the server `.env`. Production keeps `ERP_REQUIRE_MATCHING_EMAIL=true`.
- Every tool call (both connectors) is also in governance-api's audit log: admin `GET /v1/audit/events`.

Token vault (FR-17, D13): governance-api's own ERPNext connection, used only to run actions after the user confirms them.
- Users connect from the dashboard's **My connections** page (`DASHBOARD_URL`, :8445). ERPNext shows the consent screen "Company AI approvals".
- Encryption key: `/opt/company-ai/secrets/vault-keys`, created once by `deploy.sh` (owner uid 1000, mode 400). Include it in backups. Never put it in `.env` or git.
- Rotate the key: append a line `2:<openssl rand -base64 32>` to the file and redeploy. New writes use version 2; older rows still open with version 1. Remove line 1 later (rows still on it become unreadable and their users reconnect).
- Check stored connections (shows no tokens; the secret column is ciphertext):

```bash
docker exec company-ai-govdb psql -U governance -d governance -c "SELECT user_email, connector, external_user, key_version, access_expires_at, connected_at FROM connector_credentials"
```

- Offboard a user (FR-14): admin `DELETE /v1/admin/users/<email>/connections` (from the dashboard). Removes and revokes every stored credential.

Write action `erp_create_quotation` (D14): the assistant prepares a quotation, governance-api queues it, the user confirms on the dashboard (My pending actions), and governance-api creates a **Draft** quotation in ERPNext as that user.
- Self-confirm only within the pricing policy: line discount ≤ volume + tier allowance (max 12%) and net ≤ `MVP_SELF_CONFIRM_LIMIT`. Anything else is refused with the reason (Phase 2 approvers).
- ERPNext settings used: price list `ERP_PRICE_LIST` (default `Standard Selling`), VAT account `ERP_VAT_ACCOUNT` (default `VAT 14% - DPV`).
- Follow a request: `docker exec company-ai-govdb psql -U governance -d governance -c "SELECT id, status, requester_email, summary, result->>'quotation' AS quotation, error FROM approval_requests ORDER BY created_at DESC LIMIT 10"`

Governance dashboard (D15): `https://<host>:8445` (Tailscale only). **My pending actions** (confirm or reject what the assistant prepared) and **My connections** (connect ERPNext for approved actions).
- Sign-in uses the LibreChat Google OAuth client. In Google Cloud → Credentials → that Web client, the Authorized redirect URIs must include `https://<host>:8445/auth/callback`.
- Who may sign in: `ALLOWED_EMAIL_DOMAINS` in `.env` (and, while the consent screen is in Testing mode, only its test users).
- `.env`: `DASHBOARD_URL`, `DASHBOARD_PORT` (3483), `DASHBOARD_SESSION_SECRET` (changing it signs everyone out), `ALLOWED_EMAIL_DOMAINS`.
- Tailscale: `bash /opt/company-ai/tailscale-serve.sh` maps :8445 to the dashboard (already done on this server).
- Usage (D16): **My usage** for everyone, **Admin → Spend** for admins. governance-api copies LibreChat's token charges from MongoDB (`LIBRECHAT_MONGO_URI`, default `mongodb://mongodb:27017/LibreChat`) every minute into `model_usage`. Check it: `docker logs company-ai-governance-api 2>&1 | grep usage_`.
- Admin area: `https://<host>:8445/admin` for emails in `ADMIN_EMAILS` (others get 404). Overview, all approvals (reject), audit log with CSV export, connections (revoke, offboard a user), live health of every service.

## 10. ERPNext

ERPNext v16 runs as its own compose project `company-ai-erp` (`/opt/company-ai/erpnext.compose.yaml`), started by `deploy.sh`.
- Web UI: `https://<host>:8446` (Tailscale only). Inside the stack: `http://erpnext:8080`.
- `Administrator` password: `ERP_ADMIN_PASSWORD` in `/opt/company-ai/.env`. Use it for admin setup only; connectors act as the user.
- First start creates the site `frontend` (about 5 minutes). Then load the demo company once, from your machine at the repo root:

```bash
bash scripts/seed-erpnext.sh                 # setup wizard + demo data; safe to re-run
bash scripts/seed-erpnext.sh --reset-sales   # rebuild orders/deliveries/invoices/payments from the CSVs
```

The seed uses the same CSVs as the Drive folder (`demo-data/drive`), so ERPNext and Drive agree. It ends with `verify: OK` when every invoice total, balance and warehouse stock matches the CSVs.

What it creates: company "Delta Pumps & Valves Co. (Demo)" (DPV, EGP, fiscal year 2026, VAT 14%), warehouses `Cairo - DPV` and `Alexandria - DPV`, 25 items with reorder levels, 6 suppliers, 16 customers with credit limits and payment terms, 34 Q3 sales orders, 20 invoices and their payments. Rounded totals are off (Global Defaults), so balances keep piastres.

Demo users (password: `ERP_DEMO_USER_PASSWORD` in the server `.env`, set by the seed), so ERPNext's own permissions apply per person (FR-09):

| User | ERPNext roles | Sees |
|---|---|---|
| hana.helmy@deltapv.example (Sales Director) | Sales Manager | all customers and orders; no invoices |
| rana.fathy@deltapv.example and other reps E1004–E1008 | Sales User | only customers they manage (User Permission) and those customers' orders |
| aya.kamal@deltapv.example (Finance Manager) | Accounts Manager | customers, orders, invoices; no stock |
| youssef.fouad@deltapv.example (Warehouse Supervisor) | Stock User | stock; ERPNext's Stock User can also read orders (needed to ship them) |

Check what a user can see:

```bash
docker exec -it -w /home/frappe/frappe-bench/sites company-ai-erp-backend ../env/bin/python -c "import frappe; frappe.init(site='frontend', sites_path='.'); frappe.connect(); frappe.set_user('rana.fathy@deltapv.example'); print(len(frappe.get_list('Sales Order', limit_page_length=0)))"
```

## 11. Admin access from a network that blocks Tailscale

Some networks block Tailscale entirely (the client shows "logged out", control server unreachable). Admins with SSH access can reach the instance through SSH instead. This is an admin workaround only; staff access stays Tailscale-only.

```powershell
# 1. Tunnel (keep this window open)
ssh -N -L 8443:<tailscale-ip>:8443 -L 8444:<tailscale-ip>:8444 -L 8445:<tailscale-ip>:8445 -L 8446:<tailscale-ip>:8446 root@<server-public-ip>
# 2. Separate browser profile that maps the tailnet name to the tunnel (no admin rights needed)
& "C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe" --user-data-dir="$env:TEMP\brave-librechat" --host-resolver-rules="MAP <host>.<tailnet>.ts.net 127.0.0.1" https://<host>.<tailnet>.ts.net:8443
```

The certificate stays valid and Google sign-in / connector OAuth work, because the browser still uses the real hostname. Ports: 8443 chat, 8444 LibreChat admin panel, 8445 governance dashboard, 8446 ERPNext (its sign-in page opens when you click Connect).

## 12. Backup and restore

To be written in Week 3 (restic to off-server storage, tested restore).

## 13. Change log

| Date | Change |
|---|---|
| 2026-11-17 | Stack deployed (LibreChat v0.8.8), CI/CD, Tailscale HTTPS |
| 2026-11-17 | Google SSO; admin moved to SSO; email login disabled |
| 2026-11-17 | Groq and Gemini models; Gemini embeddings; file search verified |
| 2026-11-18 | mcp-google (Drive read-only) live; first tool calls verified; demo dataset |
| 2026-11-22 | ERPNext v16.53.0 deployed (internal only, :8446) |
| 2026-12-02 | ERPNext seeded with the demo company; per-user roles verified |
| 2026-12-02 | mcp-erpnext (read-only, ERPNext OAuth per user) |
| 2026-12-02 | erp_create_quotation through approvals (D14) |
| 2026-12-03 | Governance dashboard (D15): My pending actions, My connections, Google sign-in |
| 2026-12-03 | Dashboard admin area: overview, approvals, audit log + CSV, connections, health |
| 2026-12-03 | My usage and Admin spend (D16), copied from LibreChat's token accounting |
| 2026-12-02 | Token vault in governance-api (D13): ERPNext connect with PKCE, AES-256-GCM, refresh, disconnect, offboarding |
