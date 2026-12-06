# Troubleshooting

## "No source files found"

- Confirm the project root: `--root <dir>`.
- Use `--all` if the repository has no commits or the diff is empty.
- Use `--base <ref>` if the default base is not the right comparison.
- Check `--lang`; a TypeScript-only run will not see Python files.

## "Could not detect a test command"

Add a `test` script to `package.json`, or pass one explicitly:

```bash
npx lie-detector --all --test-cmd "npm test -- --runInBand"
```

For Python, the default is `python3 -m pytest -q`. If pytest is not installed,
use:

```bash
npx lie-detector --all --lang py --test-cmd "python3 -m unittest discover -s . -p 'test_*.py'"
```

## Coverage shows `n/a`

The report only reads an existing coverage file. Run the project's coverage
command first, for example:

```bash
vitest run --coverage --coverage.reporter=json-summary
python3 -m coverage run -m pytest && python3 -m coverage json
```

## A run is slow

- Lower `--max-mutants`.
- Prefer `--quick`.
- Narrow the diff with `--base`.
- Lower `--timeout` only if the suite is known to be fast.
- Avoid whole-repo runs in monorepos; audit one package at a time.

## A file was not restored

The runner restores in `finally` and installs `SIGINT`/`SIGTERM` handlers. If a
process is killed with `SIGKILL`, the handler cannot run. Backups are kept in
`.lie-detector/backup/`; restore manually by copying the `.bak` file over the
source. The backup path is printed in the report directory.

## The mutation score looks too low

- Check whether the tests actually assert return values.
- Look for survived mutants in generated or glue code; consider
  `lie-detector-ignore`.
- Some mutants are equivalent and cannot be killed by any realistic test.
- A timeout counts as killed; check the timeout count in the report.

## The mutation score looks too high

- Confirm the test command is running the tests you think it is.
- A test suite that fails for an unrelated reason will mark every mutant killed.
- Run the suite once on the original code before trusting a mutation run.

## Quick findings are noisy

Quick mode is heuristic. Treat findings as prompts for review, not as failures.
A snapshot test or a mock interaction test can be legitimate; combine it with a
value assertion when the behavior matters.
