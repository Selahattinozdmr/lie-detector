#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "== build =="
npm run build >/dev/null

run_demo() {
  local dir="$1"
  local lang="$2"
  local label="$3"
  shift 3
  local paths=("$@")
  local before_ref
  local after_ref
  local before_hash
  local after_hash
  local start
  local elapsed

  before_ref="$(git status --porcelain -- "${paths[@]}" 2>/dev/null || true)"
  before_hash="$(find "${paths[@]}" -type f -print0 | sort -z | xargs -0 shasum -a 256 | shasum -a 256 | awk '{print $1}')"
  start="$(date +%s)"

  echo "== $label =="
  (
    cd "$dir"
    node ../../dist/cli.js --all --lang "$lang" --json > ".lie-detector-e2e.json"
  )

  elapsed="$(( $(date +%s) - start ))"
  after_ref="$(git status --porcelain -- "${paths[@]}" 2>/dev/null || true)"
  after_hash="$(find "${paths[@]}" -type f -print0 | sort -z | xargs -0 shasum -a 256 | shasum -a 256 | awk '{print $1}')"

  node - "$dir/.lie-detector-e2e.json" "$elapsed" <<'NODE'
const fs = require("node:fs");
const file = process.argv[2];
const elapsed = Number(process.argv[3]);
const report = JSON.parse(fs.readFileSync(file, "utf8"));
const coverage = report.totals.coveragePercent;
const mutation = report.totals.mutationScore;
const patterns = new Set(report.quickFindings.map((finding) => finding.pattern));
console.log(
  `coverage=${coverage}% mutation=${mutation}% elapsed=${elapsed}s mutants=${report.totals.total} patterns=${patterns.size}`,
);
if (coverage !== 100) throw new Error(`expected coverage 100, got ${coverage}`);
if (report.totals.total < 30 || report.totals.total > 50) {
  throw new Error(`expected 30-50 mutants, got ${report.totals.total}`);
}
if (mutation === null || mutation < 10 || mutation > 30) {
  throw new Error(`expected mutation between 10 and 30, got ${mutation}`);
}
if (patterns.size < 4) throw new Error(`expected at least 4 quick patterns, got ${patterns.size}`);
if (elapsed >= 60) throw new Error(`expected elapsed < 60s, got ${elapsed}s`);
NODE

  if [[ "$before_ref" != "$after_ref" ]]; then
    echo "git status changed for $dir" >&2
    diff <(printf '%s\n' "$before_ref") <(printf '%s\n' "$after_ref") >&2 || true
    exit 1
  fi
  if [[ "$before_hash" != "$after_hash" ]]; then
    echo "source/test files changed for $dir" >&2
    exit 1
  fi

  rm -f "$dir/.lie-detector-e2e.json"
}

run_demo "examples/ts-demo" "ts" "TS demo" "examples/ts-demo/src" "examples/ts-demo/test"
run_demo "examples/py-demo" "py" "Python demo" "examples/py-demo/calc.py" "examples/py-demo/test_calc.py"

echo "== all e2e checks passed =="
