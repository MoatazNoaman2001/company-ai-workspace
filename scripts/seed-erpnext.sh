#!/usr/bin/env bash
# Runs on YOUR machine (repo root): loads the Delta Pumps demo company into ERPNext on the server, and
# registers the OAuth clients of LibreChat (D12) and governance-api (D13) in ERPNext. Safe to re-run.
# Usage: bash scripts/seed-erpnext.sh [--reset-sales] [user@host]   (default root@109.199.113.161)
#   --reset-sales  delete all orders/deliveries/invoices/payments and rebuild them from the CSVs
set -euo pipefail
cd "$(dirname "$0")/.."
flags=""
if [ "${1:-}" = "--reset-sales" ]; then flags="--reset-sales"; shift; fi
target=${1:-root@109.199.113.161}
container=company-ai-erp-backend
# Values the seed needs from the server .env. They go through a root-only temp file (not the command line).
keys="ERP_PUBLIC_URL|ERP_OAUTH_CLIENT_ID|ERP_OAUTH_CLIENT_SECRET|GOV_ERP_CLIENT_ID|GOV_ERP_CLIENT_SECRET|ERP_DEMO_USER_PASSWORD|DOMAIN_SERVER|DASHBOARD_URL"

# shellcheck disable=SC2029  # $container, $keys and $flags are meant to expand here, on the client
tar -czf - demo-data/seed_erpnext.py demo-data/drive/*.csv |
  ssh -o BatchMode=yes "$target" "
    set -e
    envf=\$(mktemp) && chmod 600 \"\$envf\" && trap 'rm -f \"\$envf\"' EXIT
    grep -E '^($keys)=' /opt/company-ai/.env > \"\$envf\" || true
    docker exec -u root $container rm -rf /tmp/seed
    docker exec -i $container bash -c 'mkdir -p /tmp/seed && tar -xzf - -C /tmp/seed --strip-components=1'
    docker exec --env-file \"\$envf\" -w /home/frappe/frappe-bench/sites $container \
      ../env/bin/python /tmp/seed/seed_erpnext.py /tmp/seed/drive $flags"
