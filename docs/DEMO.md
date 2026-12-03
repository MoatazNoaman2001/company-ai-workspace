# Demo script — Company AI Workspace (5 minutes)

The story in one line: **staff ask an AI about company documents and the ERP in plain language; it only sees what
each person is allowed to see, and it never changes anything until a person confirms.**

## Before the demo (5 minutes, once)

| Check | How |
|---|---|
| Network | Tailscale on, or the SSH tunnel from `RUNBOOK.md` §11 (ports 8443, 8445, 8446) |
| Everything up | Dashboard → Admin → **Health**: all services Up |
| Chat ready | LibreChat `:8443`, model **Groq · openai/gpt-oss-120b**; MCP menu: **Google Drive** and **ERPNext** connected |
| ERPNext in chat as Rana | MCP menu → ERPNext → connected as `rana.fathy@deltapv.example` (sales rep) |
| Vault as Rana | Dashboard `:8445` → **Connections** → ERPNext connected as Rana (sign out of ERPNext at `:8446` first, or it reuses Administrator) |
| Nothing old waiting | Dashboard → **Pending actions** is empty (reject leftovers with a reason) |
| Tabs open | Chat · Dashboard (Pending actions) · ERPNext `:8446` signed in as Rana |

Demo password for the fictional employees: `grep ^ERP_DEMO_USER_PASSWORD= /opt/company-ai/.env` on the server.

## 1. Documents (45 s)

Type in chat:

> What is our discount policy for a Gold customer ordering 60 pumps?

Expect: the assistant searches Drive, reads *09-Pricing-and-Discount-Policy*, answers **5% volume + 7% Gold = 12% (the cap)**, and cites the file with a link.

Say: *"It reads Drive as me, with my Google permissions. Nothing is uploaded or copied."*

## 2. ERP data, per person (60 s)

> Which of my orders are delivered but not invoiced yet?

Expect: a short list of Rana's "To Bill" orders with totals. Then:

> Show me the invoices.

Expect: **"ERPNext says you do not have permission to read Sales Invoices."**

Say: *"Rana is a sales rep. ERPNext itself decides what she sees: 14 of 34 orders, no invoices. The AI has no admin key; every call runs as the signed-in person."*

## 3. A change, prepared but not made (60 s)

> Make a quotation for Upper Egypt Agri for 2 CP-50.

Expect: **"NOT created yet"**, the line (list 18,000, 7% Gold discount), net 33,480 + VAT = **38,167.20 EGP**, and a confirm link.

Optional, to show the guardrail:

> Give them 15% instead.

Expect: refused — **"15% discount is above the 7% allowed … the Sales Director must approve it"**.

Say: *"The pricing policy from the Drive document is enforced in code, on the server. The model cannot talk its way past it."*

## 4. A person confirms (60 s)

Open the link (or the badge on **Pending actions**).

Point at: the document view (list price → discount → net → VAT → total), the hover on **7%** ("policy allows up to 7%"), the countdown, the timeline.

Click **Confirm and run** → dialog → confirm. Expect the toast **"Quotation SAL-QTN-… created in ERPNext"** and the timeline step *Created … in ERPNext*.

Switch to the ERPNext tab → Quotation list: the new **Draft**, owner **rana.fathy**.

Say: *"Prices were checked again before it ran, and it was created with Rana's own ERPNext account from the encrypted vault — not a service account."*

## 5. Governance (60 s)

Dashboard → **Admin**:

- **Overview** — "Needs attention" first, services, tool calls per day.
- **Audit log** — filter *Approvals*: requested → approved → executed for the quotation you just made; expand a row. *"Append-only, enforced by a database trigger."*
- **Spend** — cost per day and per model. *"Every model call is priced and counted against each person's monthly budget."*

## If something goes wrong

| Symptom | Fix |
|---|---|
| Chat answers about ERP from a Drive CSV | Say "use the ERPNext tool"; the CSVs are old exports |
| Groq "rate limit" | Wait a minute or start a new chat (free tier tokens per minute) |
| Gemini 503 | Switch model to Groq |
| Confirm says "Connect ERPNext first" | That is the vault; connect on **Connections**, you return to the request |
| ERPNext page 502 after a deploy | `docker compose -p company-ai-erp -f erpnext.compose.yaml restart frontend` (deploy.sh does this) |
