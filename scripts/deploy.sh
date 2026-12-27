#!/bin/bash
set -Eeuo pipefail

trap 'echo "Deploy failed at line ${LINENO}." >&2' ERR

export PATH=/usr/local/bin:/usr/bin:/bin:$PATH
cd /var/www/kariv

# A webhook and a console deployment must not write the same Next.js build concurrently.
exec 9>/var/lock/kariv-storefront-deploy.lock
flock --timeout 900 9 || { echo 'A previous Kariv deployment is still running.' >&2; exit 1; }

git pull --ff-only origin main
revision="$(git rev-parse HEAD)"
marker="$(git rev-parse --git-path kariv-last-healthy-deploy)"

storefront_healthy() {
  local status
  status="$(curl -q --noproxy '*' -sS --max-time 10 -o /dev/null -w '%{http_code}' \
    -H 'Host: 24kariv.com' -H 'X-Forwarded-Proto: https' http://127.0.0.1:3002/)" || return 1
  [[ "$status" == 200 ]]
}

# Compare with the last healthy build, not HEAD before pull. A failed deployment
# can leave Git ahead of PM2. Manual deployments always rebuild, including env edits.
if [[ "${1:-}" == --webhook && -s "$marker" && -s .next/BUILD_ID ]] \
  && read -r deployed build_id < "$marker" \
  && [[ "$deployed" =~ ^[a-f0-9]{40}$ && "$build_id" == "$(<.next/BUILD_ID)" ]] \
  && git diff --quiet --no-ext-diff --no-renames "$deployed" "$revision" -- . \
    ':(exclude)tests/**' ':(exclude).github/**' ':(exclude)docs/**' \
    ':(exclude,glob)scripts/*.py' ':(exclude,glob)*.md' \
  && storefront_healthy; then
  echo "Only non-runtime changes since $deployed. Keeping the running storefront."
  exit 0
fi

# Invalidate before touching dependencies or .next so failures always retry.
: > "$marker"

# Use the package-manager version committed with the app instead of relying on
# whichever global pnpm release happens to be installed on the VPS.
PNPM_SPEC="$(node -p "require('./package.json').packageManager")"
echo "Deploying $(git rev-parse --short HEAD) with ${PNPM_SPEC}."

npm exec --yes "${PNPM_SPEC}" -- install --ignore-scripts --frozen-lockfile
export KARIV_PUBLIC_DEPLOYMENT=1
npm exec --yes "${PNPM_SPEC}" -- build
node scripts/check-public-indexing.mjs
pm2 restart kariv --update-env 9>&-

# Wait for the actual application, not just the process manager.
for attempt in {1..8}; do
  if [[ -s .next/BUILD_ID ]] && storefront_healthy; then
    printf '%s %s\n' "$revision" "$(<.next/BUILD_ID)" > "$marker"
    exit 0
  fi
  sleep 2
done
echo 'The storefront did not pass the post-restart check. Deployment remains unconfirmed.' >&2
exit 1
