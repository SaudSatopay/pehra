#!/usr/bin/env bash
# Run every check the project has. Each part is skipped until it exists.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"

if [ -f "$root/engine/pyproject.toml" ]; then
  echo "== engine: lint and tests"
  (cd "$root/engine" && uv run ruff check . && uv run pytest -q)
fi

if [ -f "$root/backend/pyproject.toml" ]; then
  echo "== backend: lint and tests"
  (cd "$root/backend" && uv run ruff check . ../scripts && uv run pytest -q)
fi

if [ -f "$root/web/package.json" ]; then
  echo "== web: types, lint and tests"
  (cd "$root/web" && pnpm run check)
fi

if [ -f "$root/infra/package.json" ]; then
  echo "== infra: tests and synth"
  (cd "$root/infra" && pnpm run check)
fi

echo "== all checks passed"
