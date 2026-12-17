#!/usr/bin/env bash
# Run every check the project has, from a fresh clone too: Node packages are installed from the
# lockfiles first, and uv makes the Python environments as it goes. Needs Node 22 with pnpm, and uv.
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
  (cd "$root/web" && pnpm install --frozen-lockfile --silent && pnpm run check)
fi

if [ -f "$root/infra/package.json" ]; then
  echo "== infra: tests and synth"
  (cd "$root/infra" && pnpm install --frozen-lockfile --silent && pnpm run check)
fi

echo "== all checks passed"
