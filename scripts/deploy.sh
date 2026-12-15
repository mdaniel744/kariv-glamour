#!/bin/bash
set -Eeuo pipefail

trap 'echo "Deploy failed at line ${LINENO}." >&2' ERR

export PATH=/usr/local/bin:/usr/bin:/bin:$PATH
cd /var/www/kariv

# A webhook and a console deployment must not write the same Next.js build concurrently.
exec 9>/var/lock/kariv-storefront-deploy.lock
flock --timeout 900 9 || { echo 'A previous Kariv deployment is still running.' >&2; exit 1; }

git pull --ff-only origin main

# Use the package-manager version committed with the app instead of relying on
# whichever global pnpm release happens to be installed on the VPS.
PNPM_SPEC="$(node -p "require('./package.json').packageManager")"
echo "Deploying $(git rev-parse --short HEAD) with ${PNPM_SPEC}."

npm exec --yes "${PNPM_SPEC}" -- install --ignore-scripts --frozen-lockfile
export KARIV_PUBLIC_DEPLOYMENT=1
npm exec --yes "${PNPM_SPEC}" -- build
node scripts/check-public-indexing.mjs
pm2 restart kariv --update-env 9>&-
