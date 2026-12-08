# Lie Detector

**Find tests that pass but don't test anything.**

![Lie Detector demo](demo/demo.gif)

Coverage tells you which lines ran. It does not tell you whether a test would
fail if the behavior changed. Lie Detector runs a small, local mutation audit
and shows the gap.

```text
Coverage 100%   Mutation 14% (7/50 killed)
Survived 43   Timeout 0   Quick findings 20
```

The demo tests execute every line and still let 43 of 50 behavior changes pass.
That is the point.

## Why

AI-written and coverage-driven tests often share the same shape:

- they call the function;
- they assert `true`, a snapshot, or that a mock was called;
- coverage looks great;
- a refactor breaks the behavior and the suite stays green.

Lie Detector makes that gap visible without uploading code, calling an LLM, or
requiring an API key.

**Website:** [https://selahattinozdmr.github.io/lie-detector/](https://selahattinozdmr.github.io/lie-detector/)

## Install

Requirements: Node.js 22+, Git. Python 3.9+ is required only for the Python
adapter.

From a local checkout:

```bash
git clone https://github.com/Selahattinozdmr/lie-detector
cd lie-detector
npm install
npm run build
node dist/cli.js --help
```

To put the `lie-detector` command on your PATH while developing:

```bash
npm link
lie-detector --help
```

From npm (no checkout needed):

```bash
npx lie-detector --help
```

### Claude Code skill

Copy the skill folder into your personal skills directory:

```bash
mkdir -p ~/.claude/skills
cp -R skills/test-quality-audit ~/.claude/skills/
```

Then ask Claude Code things like:

- "Do my tests really test anything?"
- "Run a mutation audit on this branch."
- "Why is coverage 100% but bugs still ship?"
- "Find the weakest tests in `src/pricing.ts`."

The skill only writes `.lie-detector/report.md` and `.lie-detector/report.json`
unless you explicitly approve a test edit.

## Usage

Audit all TypeScript/JavaScript source files:

```bash
lie-detector --all --lang ts
```

Audit the current diff against `origin/main`:

```bash
lie-detector --base origin/main
```

Fast static pass, no mutants and no test execution:

```bash
lie-detector --quick --all
```

Machine-readable output and a CI gate:

```bash
lie-detector --all --lang ts --json --fail-under 40
```

Useful flags:

| Flag | Purpose |
| --- | --- |
| `--quick` | Static test-quality checks only |
| `--base <ref>` | Diff against a Git ref |
| `--all` | Ignore the diff and scan the project |
| `--lang <ts\|py>` | Force an adapter |
| `--json` | Print the JSON report to stdout |
| `--fail-under <n>` | Exit non-zero below a mutation score |
| `--test-cmd <cmd>` | Override test-command detection |
| `--max-mutants <n>` | Bound the number of mutants (default 50) |
| `--timeout <ms>` | Timeout per mutant (default 30000) |
| `--root <dir>` | Project root |

## How it works

1. **Diff** — finds changed source files and lines, or scans the project with
   `--all`.
2. **Mutate** — parses TypeScript/JavaScript with Babel or Python with `ast`
   and generates small behavior changes on the changed lines.
3. **Run** — writes one mutant, runs the project's test command, records the
   result, and restores the original file from `.lie-detector/backup/`.
4. **Restore** — restores in a `finally` block and on `SIGINT`/`SIGTERM`. The
   tool does not commit, push, or leave mutated source behind.
5. **Report** — writes Markdown and JSON reports and prints a terminal summary.

### Mutation operators

TypeScript/JavaScript and Python share the same small operator set:

- comparison boundaries (`<`, `<=`, `>`, `>=`, `==`, `!=`, `===`, `!==`);
- boolean logic (`&&`/`||`, `and`/`or`);
- arithmetic (`+`, `-`, `*`, `/`, `%`, `//`);
- `return expr` → `return undefined` / `return None`;
- `if` and ternary condition negation;
- string, boolean, and numeric literals.

Only lines in the selected diff are mutated by default. Put
`lie-detector-ignore` on a line (or the line above) to skip it.

### Quick checks

Quick mode does not run tests. It flags:

- tests with no assertion;
- tautologies such as `expect(true).toBe(true)` / `assert True`;
- self-comparisons such as `expect(x).toBe(x)` / `assert x == x`;
- snapshot-only tests;
- mock-only tests;
- weak assertions such as `toBeDefined()` or `assert x is not None`;
- empty Python tests.

## Demo output

The repository ships two deliberately bad demos. Both have 100% line coverage
and tests that mostly assert nothing. These outputs were captured from actual
runs on 2026-12-06; timings vary by machine.

### TypeScript demo

```text
$ cd examples/ts-demo
$ node ../../dist/cli.js --all --lang ts

Lie Detector — mutation · ts
Coverage 100%   Mutation 14% (7/50 killed)
Survived 43   Timeout 0   Quick findings 20
Duration 21.05s

Reports: .lie-detector/report.md, .lie-detector/report.json
```

### Python demo

```text
$ cd examples/py-demo
$ node ../../dist/cli.js --all --lang py

Lie Detector — mutation · py
Coverage 100%   Mutation 16% (8/50 killed)
Survived 42   Timeout 0   Quick findings 18
Duration 7.13s

Reports: .lie-detector/report.md, .lie-detector/report.json
```

Run both checks yourself:

```bash
npm run e2e
```

The e2e script builds the CLI, runs both demos, asserts coverage 100%, mutation
at or below 30%, under 60 seconds per demo, and verifies that source hashes are
unchanged afterwards.

### Recording

The demo GIF is generated from `demo/demo.tape` with
[VHS](https://github.com/charmbracelet/vhs). To re-record it:

```bash
vhs demo/demo.tape
```

## Comparison

| Tool | Scope | Strengths | Trade-offs |
| --- | --- | --- | --- |
| **Coverage** (Istanbul, coverage.py) | Executed lines/branches | Fast, ubiquitous, good for finding dead code | Says nothing about assertion strength; 100% can hide weak tests |
| **Stryker** | JS/TS mutation testing | Mature, many mutators, parallel workers, HTML report | Heavier install/config; JS/TS only; not diff-first |
| **mutmut** | Python mutation testing | Established Python mutation workflow | Python only; slower; separate setup |
| **Lie Detector** | TS/JS + Python, diff-first | One small command, quick static checks, local-only, Markdown/JSON, restores source | Small operator set, sequential, no HTML/Action yet, not a replacement for Stryker/mutmut at scale |

Lie Detector is intentionally a lightweight first pass. Use it to find weak
tests in a diff, then reach for a full mutation framework when you need
exhaustive coverage of a large codebase.

## Permissions and safety

- **Local-first:** no network calls, no telemetry, no API keys, no LLM calls.
- **Writes:** source files are temporarily mutated for the duration of one test
  run. The original is backed up under `.lie-detector/backup/` and restored in a
  `finally` block and on `SIGINT`/`SIGTERM`.
- **Reports and backups:** everything the tool writes lives under
  `.lie-detector/` (`report.md`, `report.json`, `backup/`).
- **Git:** the tool never commits, pushes, creates branches, or changes remotes.
- **Trust:** run it on repositories you trust. The test command is executed with
  your shell permissions.
- **Backups:** if the process is killed with `SIGKILL`, restore manually from
  `.lie-detector/backup/*.bak`.

## Limits

- TypeScript/JavaScript via Vitest or Jest; Python via pytest. Other runners
  work with `--test-cmd`.
- Mutation runs are sequential in this MVP; there is no parallel worker pool.
- The built-in mutator is deliberately small. Stryker and mutmut are not
  bundled.
- Equivalent mutants cannot be killed by a meaningful test; review survivors
  manually before treating every one as a missing assertion.
- A timeout counts as a killed mutant, but the timeout count stays visible.
- Coverage is read from existing `coverage-summary.json` or `coverage.json`
  files; the tool does not generate coverage itself.
- HTML report, GitHub Action, Docker install, and benchmark suite are not part
  of the 0.1.0 MVP.

## Development

```bash
npm run build     # compile TypeScript to dist/
npm test          # Vitest suite
npm run test:py   # Python unittest suite
npm run e2e       # build + both demos + restore checks
```

## License

MIT. See [LICENSE](LICENSE).

Built by [Ozdex](https://ozdex.dev/?utm_source=github&utm_medium=readme).
