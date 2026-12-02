#!/usr/bin/env bash
# Runs ON THE SERVER from /opt/company-ai (CI uploads it there with the compose files).
# Pulls pinned images, starts the stack, and fails if LibreChat is not healthy.
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "ERROR: $(pwd)/.env is missing. Run: bash bootstrap-env.sh" >&2
  exit 1
fi
if grep -q '__HEX[0-9]*__' .env; then
  echo "ERROR: .env still has ungenerated secrets. Run: bash bootstrap-env.sh" >&2
  exit 1
fi

# FR-17 vault key: created once, here on the server; never in git or .env. governance-api runs as uid 1000.
# Losing it does not leak anything, but every stored connection becomes unreadable (users connect again).
if [ ! -s secrets/vault-keys ]; then
  echo "==> creating the token vault key (secrets/vault-keys)"
  install -d -m 700 secrets
  (umask 077; printf '1:%s\n' "$(openssl rand -base64 32)" > secrets/vault-keys)
fi
chown 1000:1000 secrets/vault-keys
chmod 400 secrets/vault-keys

echo "==> pulling images"
docker compose pull --quiet
echo "==> starting stack"
docker compose up -d --remove-orphans

# `up -d` does not restart containers when only mounted config changed; do it explicitly.
config_hash=$(cat .env librechat.yaml | sha256sum | cut -d' ' -f1)
if [ "$(cat .deployed-config-hash 2>/dev/null || true)" != "$config_hash" ]; then
  echo "==> config changed, restarting app containers"
  docker compose up -d --force-recreate api rag_api admin-panel
  echo "$config_hash" > .deployed-config-hash
fi

echo "==> waiting for LibreChat health"
status=starting
for _ in $(seq 1 40); do
  status=$(docker inspect -f '{{.State.Health.Status}}' company-ai-api 2>/dev/null || echo missing)
  [ "$status" = healthy ] && break
  sleep 5
done

docker compose ps --format 'table {{.Name}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'

if [ "$status" != healthy ]; then
  echo "ERROR: LibreChat is $status" >&2
  docker compose logs --tail=80 api >&2
  exit 1
fi

# LibreChat falls back to defaults on an invalid librechat.yaml; treat that as a failed deploy.
if docker compose logs --since 10m api 2>&1 | grep -qiE 'invalid custom config|config validation error'; then
  echo "ERROR: librechat.yaml was rejected:" >&2
  docker compose logs --since 10m api 2>&1 | grep -iE -A5 'invalid custom config|config validation error' >&2
  exit 1
fi

# ERPNext (separate compose project, joins the main network as "erpnext").
if [ -f erpnext.compose.yaml ]; then
  echo "==> ERPNext"
  erp=(docker compose -p company-ai-erp -f erpnext.compose.yaml --env-file .env)
  "${erp[@]}" pull --quiet
  backend_before=$(docker inspect -f '{{.Id}}' company-ai-erp-backend 2>/dev/null || true)
  "${erp[@]}" up -d --remove-orphans
  # The frontend's nginx resolves the backend's IP once at start. A recreated backend gets a new IP,
  # so restart the frontend too, or every request answers 502.
  if [ "$(docker inspect -f '{{.Id}}' company-ai-erp-backend 2>/dev/null || true)" != "$backend_before" ]; then
    echo "==> ERPNext backend recreated, restarting frontend"
    "${erp[@]}" restart frontend
  fi
  echo "==> waiting for ERPNext (first start creates the site, ~3-5 min)"
  erp_ok=no
  for _ in $(seq 1 90); do
    if docker exec company-ai-api node -e "fetch('http://erpnext:8080/api/method/ping').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
      erp_ok=yes; break
    fi
    sleep 5
  done
  "${erp[@]}" ps --format 'table {{.Name}}\t{{.Status}}'
  if [ "$erp_ok" != yes ]; then
    echo "ERROR: ERPNext did not answer /api/method/ping" >&2
    "${erp[@]}" logs --tail=40 create-site backend >&2
    exit 1
  fi
fi

docker image prune -f >/dev/null
echo "==> deploy OK"
