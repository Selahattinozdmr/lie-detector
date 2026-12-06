# Report format

The CLI always writes two files under `.lie-detector/`:

- `report.md` — human-readable summary;
- `report.json` — stable machine-readable data.

## JSON shape

```json
{
  "version": "0.1.0",
  "generatedAt": "2026-12-06T00:00:00.000Z",
  "root": "/absolute/project/path",
  "language": "ts",
  "mode": "mutation",
  "base": "origin/main",
  "usedAll": false,
  "durationMs": 1234,
  "testCommand": "npm test",
  "coverage": { "percent": 100, "source": "coverage/coverage-summary.json" },
  "files": ["src/pricing.ts", "test/pricing.test.ts"],
  "mutants": [
    {
      "mutant": {
        "id": "src/pricing.ts:42:10:1",
        "file": "src/pricing.ts",
        "line": 42,
        "column": 10,
        "operator": "> -> >=",
        "original": ">",
        "replacement": ">=",
        "mutatedSource": "..."
      },
      "status": "survived",
      "durationMs": 120,
      "exitCode": 0,
      "signal": null,
      "stdout": "",
      "stderr": ""
    }
  ],
  "quickFindings": [
    {
      "file": "test/pricing.test.ts",
      "line": 18,
      "testName": "applies discount",
      "pattern": "tautology",
      "message": "Assertion compares a literal to itself.",
      "severity": "high"
    }
  ],
  "totals": {
    "total": 1,
    "killed": 0,
    "survived": 1,
    "timeout": 0,
    "error": 0,
    "mutationScore": 0,
    "coveragePercent": 100,
    "quickFindings": 1
  },
  "weakestTests": [
    {
      "file": "test/pricing.test.ts",
      "line": 18,
      "testName": "applies discount",
      "findings": 1,
      "patterns": ["tautology"]
    }
  ]
}
```

## Score rules

- `mutationScore = killed / total * 100`, rounded to one decimal.
- `killed` includes both `killed` and `timeout` results.
- `total` includes every attempted mutant, including errors.
- `mutationScore` is `null` when no mutants ran (for example, `--quick`).
- `coveragePercent` is `null` when no supported coverage file exists.

## Coverage sources

The reader checks, in order:

1. `coverage/coverage-summary.json` (Istanbul/v8, reads `total.lines.pct`)
2. `coverage-summary.json`
3. `coverage.json` (coverage.py, reads `totals.percent_covered`)
4. `coverage/coverage.json`

The report never runs coverage itself. Generate coverage with the project's own
test command first.
