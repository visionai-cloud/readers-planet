#!/usr/bin/env bash
# Puts a release live on the VPS. The deploy workflow copies this folder's files to /opt/readers-planet and runs:
#   IMAGE_TAG=<commit> bash deploy.sh
# To go back to an earlier release (images of the last 7 days are kept), run the same with its commit. Migrations
# are not undone: go back only to a release that works with the database as it now is (docs/OPERATIONS.md).
set -euo pipefail
cd "$(dirname "$0")"
: "${IMAGE_TAG:?Set IMAGE_TAG to the commit of the release}"
export IMAGE_TAG
compose() { docker compose -f compose.prod.yaml "$@"; }

# The migration image too: it is in its own profile, out of `up`.
compose --profile migrate pull --quiet
# The database first: a release may need its new columns. A failed migration stops here, and the running release
# carries on serving.
compose run --rm migrate
# Replaces only what changed, and waits until the web and the API answer their health checks.
compose up -d --remove-orphans --wait
echo "$(date -u +%FT%TZ) $IMAGE_TAG" >>releases.log
docker image prune -af --filter "until=168h" >/dev/null
echo "Release $IMAGE_TAG is live."
