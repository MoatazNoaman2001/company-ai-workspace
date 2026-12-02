"""Seed ERPNext with the Delta Pumps & Valves demo company (the same data as the Drive docs).

Runs INSIDE the ERPNext backend container, with the bench Python:
    cd /home/frappe/frappe-bench/sites && ../env/bin/python /tmp/seed/seed_erpnext.py /tmp/seed/drive
Use scripts/seed-erpnext.sh, which copies this file and the CSVs in and runs it.

Safe to re-run: every step skips what already exists. Order of steps:
  1. setup wizard (company, EGP, fiscal year 2026, Africa/Cairo); this also enables the scheduler
  2. masters: groups, warehouses CAI/ALX, payment terms, VAT 14%, suppliers, items (+ reorder levels)
  3. users with ERPNext roles; sales reps only see their own customers (User Permission)
  4. customers (tier, terms, account manager)
  5. opening stock on 2026-06-30, sized so that after Q3 deliveries the stock equals 13-Inventory-Stock
  6. Q3 sales orders -> delivery notes -> sales invoices (same numbers as 12-Invoices) -> payments
  7. credit limits (last, so seeding historical orders is not blocked by them)
Also (D12): LibreChat's OAuth client in ERPNext and demo-user passwords, from the server .env.
"""

import csv
import datetime as dt
import os
import sys
from collections import defaultdict
from pathlib import Path

import frappe

SITE = "frontend"
COMPANY = "Delta Pumps & Valves Co. (Demo)"
ABBR = "DPV"
OPENING_DATE = "2026-06-30"
WAREHOUSES = {"CAI": "Cairo", "ALX": "Alexandria"}
SHIP_FROM = "CAI"  # every Q3 order ships from Cairo

# ERPNext roles per demo employee (FR-09: ERPNext's own permissions decide what each person sees).
# "own_customers": the user only sees customers where they are account manager (and their orders/invoices).
PERSONAS = {
    "E1002": {"roles": ["Sales Manager", "Sales User"], "own_customers": False},      # Sales Director
    "E1003": {"roles": ["Sales User"], "own_customers": True},                       # Key Account Manager
    "E1004": {"roles": ["Sales User"], "own_customers": True},
    "E1005": {"roles": ["Sales User"], "own_customers": True},
    "E1006": {"roles": ["Sales User"], "own_customers": True},
    "E1007": {"roles": ["Sales User"], "own_customers": True},
    "E1008": {"roles": ["Sales User"], "own_customers": True},
    "E1010": {"roles": ["Accounts Manager", "Accounts User"], "own_customers": False},  # Finance Manager
    "E1019": {"roles": ["Stock User"], "own_customers": False},                      # Warehouse Supervisor
}


def log(msg):
    print(msg, flush=True)


def read_csv(data_dir, name):
    with open(Path(data_dir) / name, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def wh(code):
    return f"{WAREHOUSES[code]} - {ABBR}"


def ensure(doctype, name, fields, **insert_kwargs):
    """Insert the doc unless a doc with this name exists. Returns the name."""
    if frappe.db.exists(doctype, name):
        return name
    doc = frappe.get_doc({"doctype": doctype, **fields})
    doc.insert(**insert_kwargs)
    return doc.name


def add_days(date_str, days):
    return (dt.date.fromisoformat(date_str) + dt.timedelta(days=days)).isoformat()


# ---------------------------------------------------------------------------
def setup_wizard():
    if frappe.is_setup_complete():
        log("setup wizard: already complete")
        return
    from frappe.desk.page.setup_wizard.setup_wizard import setup_complete

    setup_complete({
        "language": "English",
        "country": "Egypt",
        "timezone": "Africa/Cairo",
        "currency": "EGP",
        "company_name": COMPANY,
        "company_abbr": ABBR,
        "chart_of_accounts": "Standard",
        "fy_start_date": "2026-01-01",
        "fy_end_date": "2026-12-31",
        "enable_telemetry": 0,
    })
    frappe.db.commit()
    if not frappe.is_setup_complete():
        raise SystemExit("setup wizard failed; see Error Log in ERPNext")
    log("setup wizard: done")


def masters(data):
    # Keep exact totals (the Drive CSVs have piastres); ERPNext rounds to whole pounds by default.
    # Save the doc (not set_single_value) so its on_update refreshes the cached defaults new invoices read.
    gd = frappe.get_doc("Global Defaults")
    if not gd.disable_rounded_total:
        gd.disable_rounded_total = 1
        gd.save()
    for group in sorted({r["category"] for r in data["items"]}):
        ensure("Item Group", group, {"item_group_name": group, "parent_item_group": "All Item Groups"})
    for tier in ("Gold", "Silver", "Bronze"):
        ensure("Customer Group", tier, {"customer_group_name": tier, "parent_customer_group": "All Customer Groups"})
    ensure("Territory", "Egypt", {"territory_name": "Egypt", "parent_territory": "All Territories"})
    ensure("Supplier Group", "Demo Vendors", {"supplier_group_name": "Demo Vendors", "parent_supplier_group": "All Supplier Groups"})

    parent_wh = frappe.db.get_value("Warehouse", {"company": COMPANY, "is_group": 1, "parent_warehouse": ["in", ["", None]]})
    for code, label in WAREHOUSES.items():
        ensure("Warehouse", wh(code), {"warehouse_name": label, "company": COMPANY, "parent_warehouse": parent_wh})

    for days in sorted({int(r["payment_terms_days"]) for r in data["customers"]}):
        term = f"Net {days}"
        ensure("Payment Term", term, {"payment_term_name": term, "invoice_portion": 100,
                                       "due_date_based_on": "Day(s) after invoice date", "credit_days": days})
        ensure("Payment Terms Template", term, {"template_name": term, "terms": [
            {"payment_term": term, "invoice_portion": 100, "due_date_based_on": "Day(s) after invoice date", "credit_days": days}]})

    duties = frappe.db.get_value("Account", {"company": COMPANY, "account_name": "Duties and Taxes", "is_group": 1})
    ensure("Account", f"VAT 14% - {ABBR}", {"account_name": "VAT 14%", "parent_account": duties, "company": COMPANY,
                                             "account_type": "Tax", "tax_rate": 14})

    for s in data["suppliers"]:
        country = s["country"] if frappe.db.exists("Country", s["country"]) else None
        ensure("Supplier", s["name"], {"supplier_name": s["name"], "supplier_group": "Demo Vendors", "country": country})

    suppliers = {s["supplier_id"]: s for s in data["suppliers"]}
    reorder = defaultdict(list)
    for r in data["stock"]:
        reorder[r["sku"]].append({"warehouse": wh(r["warehouse"]), "warehouse_reorder_level": float(r["reorder_level"]),
                                  "warehouse_reorder_qty": float(r["reorder_qty"]), "material_request_type": "Purchase"})
    for it in data["items"]:
        sup = suppliers[it["supplier_id"]]
        ensure("Item", it["sku"], {
            "item_code": it["sku"], "item_name": it["name"], "item_group": it["category"], "stock_uom": "Nos",
            "is_stock_item": 1, "include_item_in_manufacturing": 0,
            "standard_rate": float(it["unit_price_egp"]),       # creates the Standard Selling price
            "valuation_rate": float(it["unit_cost_egp"]),
            "lead_time_days": int(sup["lead_time_days"]),
            "item_defaults": [{"company": COMPANY, "default_warehouse": wh(SHIP_FROM), "default_supplier": sup["name"]}],
            "reorder_levels": reorder[it["sku"]],
        })
    frappe.db.commit()
    log(f"masters: {len(data['items'])} items, {len(data['suppliers'])} suppliers, warehouses {', '.join(map(wh, WAREHOUSES))}")


def users(data):
    emps = {e["emp_id"]: e for e in data["employees"]}
    for emp_id, p in PERSONAS.items():
        e = emps[emp_id]
        first, last = e["name"].split(" ", 1)
        if not frappe.db.exists("User", e["email"]):
            frappe.get_doc({"doctype": "User", "email": e["email"], "first_name": first, "last_name": last,
                            "user_type": "System User", "send_welcome_email": 0,
                            "roles": [{"role": r} for r in p["roles"]]}).insert()
    frappe.db.commit()
    log(f"users: {len(PERSONAS)} demo users")


def customers(data):
    emps = {e["emp_id"]: e for e in data["employees"]}
    for c in data["customers"]:
        manager = emps[c["account_manager_emp_id"]]["email"]
        ensure("Customer", c["name"], {
            "customer_name": c["name"], "customer_type": "Company", "customer_group": c["tier"],
            "territory": "Egypt", "payment_terms": f"Net {c['payment_terms_days']}",
            "account_manager": manager if frappe.db.exists("User", manager) else None,
        })
        if PERSONAS.get(c["account_manager_emp_id"], {}).get("own_customers"):
            if not frappe.db.exists("User Permission", {"user": manager, "allow": "Customer", "for_value": c["name"]}):
                frappe.get_doc({"doctype": "User Permission", "user": manager, "allow": "Customer",
                                "for_value": c["name"], "apply_to_all_doctypes": 1}).insert()
    frappe.db.commit()
    log(f"customers: {len(data['customers'])}")


def opening_stock(data):
    if frappe.db.exists("Stock Reconciliation", {"company": COMPANY, "purpose": "Opening Stock", "docstatus": 1}):
        log("opening stock: already posted")
        return
    shipped = defaultdict(float)
    for line in data["orders"]:
        if line["status"] in ("Delivered", "Invoiced", "Paid"):
            shipped[line["sku"]] += float(line["qty"])
    cost = {i["sku"]: float(i["unit_cost_egp"]) for i in data["items"]}
    sr = frappe.new_doc("Stock Reconciliation")
    sr.update({"company": COMPANY, "purpose": "Opening Stock", "posting_date": OPENING_DATE, "set_posting_time": 1,
               "expense_account": frappe.db.get_value("Account", {"company": COMPANY, "account_name": "Temporary Opening"})})
    for r in data["stock"]:
        qty = float(r["on_hand"]) + (shipped[r["sku"]] if r["warehouse"] == SHIP_FROM else 0)
        sr.append("items", {"item_code": r["sku"], "warehouse": wh(r["warehouse"]), "qty": qty, "valuation_rate": cost[r["sku"]]})
    sr.insert()
    sr.submit()
    frappe.db.commit()
    log(f"opening stock: {sr.name} ({len(sr.items)} rows) on {OPENING_DATE}")


def sales(data):
    from erpnext.accounts.doctype.payment_entry.payment_entry import get_payment_entry
    from erpnext.selling.doctype.sales_order.sales_order import make_delivery_note
    from erpnext.stock.doctype.delivery_note.delivery_note import make_sales_invoice

    customers = {c["cust_id"]: c["name"] for c in data["customers"]}
    invoices = {i["so_id"]: i for i in data["invoices"]}
    vat = {"charge_type": "On Net Total", "account_head": f"VAT 14% - {ABBR}", "rate": 14, "description": "VAT 14%"}
    orders = defaultdict(list)
    for line in data["orders"]:
        orders[line["so_id"]].append(line)

    mismatches = []
    for so_id, lines in sorted(orders.items()):
        if frappe.db.exists("Sales Order", so_id):
            continue
        head = lines[0]
        so = frappe.new_doc("Sales Order")
        so.update({"customer": customers[head["cust_id"]], "company": COMPANY, "transaction_date": head["order_date"],
                   "delivery_date": add_days(head["order_date"], 14), "selling_price_list": "Standard Selling",
                   "ignore_pricing_rule": 1, "set_warehouse": wh(SHIP_FROM), "disable_rounded_total": 1})
        for ln in lines:
            price, disc = float(ln["unit_price_egp"]), float(ln["discount_pct"])
            so.append("items", {"item_code": ln["sku"], "qty": float(ln["qty"]), "price_list_rate": price,
                                "discount_percentage": disc, "rate": round(price * (1 - disc / 100), 2),
                                "delivery_date": add_days(head["order_date"], 14), "warehouse": wh(SHIP_FROM)})
        so.append("taxes", vat)
        so.insert(set_name=so_id)
        status = head["status"]
        if status == "Draft":
            continue
        so.submit()
        if status == "Submitted":
            continue

        inv = invoices.get(so_id)
        ship_date = min(add_days(head["order_date"], 7), inv["invoice_date"] if inv else "2026-10-31")
        dn = make_delivery_note(so.name)
        dn.update({"posting_date": ship_date, "set_posting_time": 1})
        dn.insert()
        dn.submit()
        if not inv:
            continue

        si = make_sales_invoice(dn.name)
        si.update({"posting_date": inv["invoice_date"], "set_posting_time": 1, "due_date": inv["due_date"],
                   "ignore_default_payment_terms_template": 1, "payment_terms_template": None,
                   "disable_rounded_total": 1})
        si.set("payment_schedule", [])
        si.insert(set_name=inv["invoice_id"])
        si.submit()
        if abs(si.grand_total - float(inv["total_egp"])) > 0.05:
            mismatches.append(f"{si.name}: ERPNext {si.grand_total} vs CSV {inv['total_egp']}")

        paid = float(inv["paid_egp"] or 0)
        si.reload()
        if paid > si.outstanding_amount + 0.05:
            mismatches.append(f"{si.name}: paid {paid} > outstanding {si.outstanding_amount} "
                              f"(grand {si.grand_total}, rounded {si.rounded_total})")
        paid = min(paid, si.outstanding_amount)
        if paid > 0:
            pe = get_payment_entry("Sales Invoice", si.name, party_amount=paid)
            pe.update({"posting_date": inv["last_payment_date"], "reference_no": f"DEMO-{si.name}",
                       "reference_date": inv["last_payment_date"], "paid_amount": paid, "received_amount": paid})
            pe.references[0].allocated_amount = paid
            pe.insert()
            pe.submit()
        frappe.db.commit()
    frappe.db.commit()
    log(f"sales: {len(orders)} orders, {len(invoices)} invoices")
    for m in mismatches:
        log(f"  WARNING total mismatch {m}")


def register_oauth_client(cid, secret, app_name, redirect):
    if not (cid and secret and redirect):
        log(f"oauth: '{app_name}' skipped (client id, secret or base URL not passed)")
        return
    fields = {"app_name": app_name, "client_secret": secret, "scopes": "all openid",
              "redirect_uris": redirect, "default_redirect_uri": redirect, "grant_type": "Authorization Code",
              "response_type": "Code", "token_endpoint_auth_method": "Client Secret Post", "skip_authorization": 0}
    if frappe.db.exists("OAuth Client", cid):
        doc = frappe.get_doc("OAuth Client", cid)
        doc.update(fields)
        doc.save()
    else:
        frappe.get_doc({"doctype": "OAuth Client", **fields}).insert(set_name=cid)
    log(f"oauth: '{app_name}' registered, redirect {redirect}")


def oauth_and_logins(data):
    """D12/D13: register LibreChat and governance-api as OAuth clients of ERPNext, set the public URL, and (demo only) give the
    demo employees a password so a person can sign in as them. Values come from the server .env."""
    from frappe.installer import update_site_config
    from frappe.utils.password import update_password

    env = os.environ
    if env.get("ERP_PUBLIC_URL"):
        update_site_config("host_name", env["ERP_PUBLIC_URL"].rstrip("/"))
    librechat, dashboard = env.get("DOMAIN_SERVER"), env.get("DASHBOARD_URL")
    # Read tools: LibreChat's MCP OAuth (D12).
    register_oauth_client(env.get("ERP_OAUTH_CLIENT_ID"), env.get("ERP_OAUTH_CLIENT_SECRET"),
                          "LibreChat (Company AI Workspace)",
                          librechat and f"{librechat.rstrip('/')}/api/mcp/erpnext/oauth/callback")
    # Approved write actions: governance-api's token vault, connected from the dashboard (D13, FR-17).
    register_oauth_client(env.get("GOV_ERP_CLIENT_ID"), env.get("GOV_ERP_CLIENT_SECRET"),
                          "Company AI approvals (runs actions you confirm)",
                          dashboard and f"{dashboard.rstrip('/')}/connections/erpnext/callback")
    if env.get("ERP_DEMO_USER_PASSWORD"):
        emails = {e["emp_id"]: e["email"] for e in data["employees"]}
        for emp_id in PERSONAS:
            update_password(emails[emp_id], env["ERP_DEMO_USER_PASSWORD"])
        log(f"logins: password set for {len(PERSONAS)} demo users")
    frappe.db.commit()


def reset_sales():
    """--reset-sales: cancel and delete all payments, invoices, deliveries and orders, and the credit limits,
    so sales() can rebuild them. Masters, users and opening stock stay."""
    for doctype in ("Payment Entry", "Sales Invoice", "Delivery Note", "Sales Order"):
        for name in frappe.get_all(doctype, filters={"company": COMPANY}, pluck="name", order_by="creation desc"):
            doc = frappe.get_doc(doctype, name)
            if doc.docstatus == 1:
                doc.flags.ignore_links = True
                doc.cancel()
            frappe.delete_doc(doctype, name, force=1, ignore_permissions=True)
        frappe.db.commit()
        log(f"reset: removed all {doctype}")
    for name in frappe.get_all("Customer", pluck="name"):
        frappe.db.delete("Customer Credit Limit", {"parent": name, "parenttype": "Customer"})
    frappe.db.commit()
    log("reset: removed credit limits")


def credit_limits(data):
    for c in data["customers"]:
        cust = frappe.get_doc("Customer", c["name"])
        if any(cl.company == COMPANY for cl in cust.credit_limits):
            continue
        cust.append("credit_limits", {"company": COMPANY, "credit_limit": float(c["credit_limit_egp"])})
        # Some demo customers are already over their limit (that's a scenario in the Drive docs);
        # ERPNext refuses a limit below the current balance, so skip that one validation here.
        cust.flags.ignore_validate = True
        cust.save()
    frappe.db.commit()
    log("credit limits: set")


def verify(data):
    """Compare ERPNext with the Drive CSVs: invoice totals and balances, and stock per warehouse."""
    problems = []
    for inv in data["invoices"]:
        si = frappe.db.get_value("Sales Invoice", inv["invoice_id"], ["grand_total", "outstanding_amount"], as_dict=True)
        if not si:
            problems.append(f"{inv['invoice_id']} missing")
            continue
        due = float(inv["total_egp"]) - float(inv["paid_egp"] or 0)
        if abs(si.grand_total - float(inv["total_egp"])) > 0.05 or abs(si.outstanding_amount - due) > 0.05:
            problems.append(f"{inv['invoice_id']}: total {si.grand_total} vs {inv['total_egp']}, "
                            f"outstanding {si.outstanding_amount} vs {due:.2f}")
    for r in data["stock"]:
        qty = frappe.db.get_value("Bin", {"item_code": r["sku"], "warehouse": wh(r["warehouse"])}, "actual_qty") or 0
        if abs(qty - float(r["on_hand"])) > 0.001:
            problems.append(f"stock {r['sku']} {r['warehouse']}: {qty} vs {r['on_hand']}")
    for p in problems:
        log(f"  MISMATCH {p}")
    log(f"verify: {'OK, ERPNext matches the Drive CSVs' if not problems else f'{len(problems)} mismatches'}")


def main(data_dir):
    data = {
        "employees": read_csv(data_dir, "03-Employees.csv"),
        "items": read_csv(data_dir, "08-Product-Price-List-2026.csv"),
        "customers": read_csv(data_dir, "10-Customers.csv"),
        "orders": read_csv(data_dir, "11-Sales-Orders-Q3-2026.csv"),
        "invoices": read_csv(data_dir, "12-Invoices-and-Payments.csv"),
        "stock": read_csv(data_dir, "13-Inventory-Stock-2026-10-31.csv"),
        "suppliers": read_csv(data_dir, "14-Suppliers.csv"),
    }
    frappe.init(site=SITE, sites_path=".")
    frappe.connect()
    frappe.set_user("Administrator")
    frappe.flags.mute_emails = True
    try:
        setup_wizard()
        if "--reset-sales" in sys.argv:
            reset_sales()
        masters(data)
        users(data)
        oauth_and_logins(data)
        customers(data)
        opening_stock(data)
        sales(data)
        credit_limits(data)
        verify(data)
        log("seed OK")
    finally:
        frappe.destroy()


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    main(args[0] if args else "/tmp/seed/drive")
