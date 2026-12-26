#!/usr/bin/env bash
set -euo pipefail

# Self-signs a private, permanent unlisted Firefox .xpi using your free
# addons.mozilla.org (AMO) API credentials.
#
# Usage:
#   AMO_JWT_ISSUER="..." AMO_JWT_SECRET="..." ./scripts/self-sign-firefox.sh [gecko-id] [display-name]

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
GECKO_ID="${1:-vanish-personal-$(whoami | tr -cd 'a-z0-9-')@local.vanish}"
DISPLAY_NAME="${2:-VANISH — Cinematic Meet Exit}"

if [[ -z "${AMO_JWT_ISSUER:-}" || -z "${AMO_JWT_SECRET:-}" ]]; then
  echo "Missing AMO_JWT_ISSUER or AMO_JWT_SECRET." >&2
  echo "Create free API keys at https://addons.mozilla.org/developers/addon/api/key/" >&2
  echo "Then run:" >&2
  echo "  AMO_JWT_ISSUER='...' AMO_JWT_SECRET='...' $0 '$GECKO_ID' '$DISPLAY_NAME'" >&2
  exit 1
fi

node "$ROOT/scripts/build.mjs" --gecko-id "$GECKO_ID" --name "$DISPLAY_NAME"

mkdir -p "$ROOT/release/self-signed"
npx --yes web-ext sign \
  --source-dir "$ROOT/dist/firefox" \
  --artifacts-dir "$ROOT/release/self-signed" \
  --channel unlisted

echo ""
echo "Done. Drag the signed .xpi in release/self-signed/ into Firefox to install permanently."
