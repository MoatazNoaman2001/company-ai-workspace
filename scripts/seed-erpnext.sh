#!/usr/bin/env bash
# Runs on YOUR machine (repo root): loads the Delta Pumps demo company into ERPNext on the server.
# Safe to re-run. Usage: bash scripts/seed-erpnext.sh [--reset-sales] [user@host]   (default root@109.199.113.161)
#   --reset-sales  delete all orders/deliveries/invoices/payments and rebuild them from the CSVs
set -euo pipefail
cd "$(dirname "$0")/.."
flags=""
if [ "${1:-}" = "--reset-sales" ]; then flags="--reset-sales"; shift; fi
target=${1:-root@109.199.113.161}
container=company-ai-erp-backend

tar -czf - demo-data/seed_erpnext.py demo-data/drive/*.csv |
  ssh -o BatchMode=yes "$target" "
    docker exec -u root $container rm -rf /tmp/seed &&
    docker exec -i $container bash -c 'mkdir -p /tmp/seed && tar -xzf - -C /tmp/seed --strip-components=1' &&
    docker exec -w /home/frappe/frappe-bench/sites $container ../env/bin/python /tmp/seed/seed_erpnext.py /tmp/seed/drive $flags"
