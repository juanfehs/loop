#!/usr/bin/env bash
# Installs dependencies when a Claude Code cloud session starts. Does nothing on a personal computer.
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/..}" || exit 1

stamp=node_modules/.cloud-setup.sha256
if sha256sum --check --status "$stamp" 2>/dev/null; then
  echo "Loop: dependencies already installed"
  exit 0
fi
rm -f "$stamp"
if npm ci --no-audit --no-fund; then
  sha256sum package-lock.json scripts/cloud-setup.sh > "$stamp"
  echo "Loop: ready. Run 'npm run check' and 'npm run e2e'."
else
  echo "Loop: npm ci failed, run it again to see the error" >&2
  exit 1
fi
