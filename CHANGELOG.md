# Changelog

All notable changes to this project are documented here.

## 0.1.0 - 2026-12-06

### Added

- `lie-detector` CLI with `--quick`, `--base`, `--all`, `--lang`, `--json`,
  `--fail-under`, `--test-cmd`, `--max-mutants`, `--timeout`, and `--root`.
- Diff-scoped mutation testing for TypeScript/JavaScript (Babel AST) and Python
  (`ast` + `ast.unparse`).
- Built-in mutation operators for comparisons, boolean logic, arithmetic,
  return values, condition negation, and literals.
- Test-command detection for Vitest, Jest, and pytest, plus `--test-cmd`.
- Safe restore: backups under `.lie-detector/backup/`, restore in `finally`,
  and `SIGINT`/`SIGTERM` handlers.
- Quick static checks for no-assertion, tautology, self-comparison,
  snapshot-only, mock-only, weak-assertion, and empty Python tests.
- Markdown and JSON reports, terminal summary, coverage comparison, survived
  mutants, weakest tests, and a suggested test skeleton.
- `test-quality-audit` Claude Code skill with progressive-disclosure references.
- TypeScript and Python demos with 100% coverage, 50 mutants each, and weak
  AI-style tests.
- End-to-end script that checks coverage, mutation threshold, runtime, and
  source restoration.

### Known limits

- Sequential mutation runs; no parallel workers.
- No HTML report, GitHub Action, Docker install, or benchmark suite yet.
- Stryker and mutmut are not bundled.
- Coverage must already exist as `coverage-summary.json` or `coverage.json`.
