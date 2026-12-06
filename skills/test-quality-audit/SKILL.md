---
name: test-quality-audit
description: Audit whether tests actually verify behavior instead of merely executing code. Use when the user asks "do my tests really test anything?", "why is coverage high but bugs still ship?", "mutation testing", "test quality", "weak tests", "AI-written tests", "tests pass but don't test anything", or wants a mutation score for a diff. Runs local quick checks and optional mutation testing for TypeScript/JavaScript (vitest or jest) and Python (pytest). No network calls, no commits, no pushes.
---

# Test Quality Audit

Coverage answers "was this line executed?" It does not answer "would a test fail
if this line were wrong?" This skill finds the gap between the two.

## When to use

Use this skill when the user:

- asks whether their tests are real or just coverage theater;
- has AI-written tests that pass but assert little;
- wants a mutation score for a diff, branch, or whole repository;
- asks why a refactor keeps breaking despite "100% coverage";
- wants to strengthen tests before a release or PR.

Do not use it to generate a full test suite from scratch. This skill audits and
suggests; the user stays in control of writing tests.

## Core rule

**Never write to the user's source or test files without explicit approval.**
The CLI writes only `.lie-detector/report.md` and `.lie-detector/report.json`.
Mutation runs write a mutated file temporarily and restore it in a `finally`
block and on `SIGINT`/`SIGTERM`.

## Workflow

### 1. Establish scope

Ask only if the answer is not obvious from the conversation:

- Project root (default: current directory).
- Diff scope (default: merge-base against `origin/main`, then `HEAD~1`), or
  `--all` for the whole project.
- Language (auto-detected from the files).

Prefer the smallest scope that answers the question. A diff audit is faster and
less noisy than a whole-repo audit.

### 2. Run quick checks first

```bash
npx lie-detector --quick --all
```

This performs static checks only: no mutants, no test execution, no file writes
outside `.lie-detector/`. It catches tests with no assertions, tautologies,
self-comparisons, snapshot-only tests, mock-only tests, weak assertions, and
empty Python tests.

If the user wants a fast first pass, stop here and report the findings. If they
want proof, continue to mutation testing.

### 3. Run mutation testing

```bash
npx lie-detector --all --lang ts --max-mutants 50
npx lie-detector --all --lang py --max-mutants 50
```

For a diff:

```bash
npx lie-detector --base origin/main
```

Useful controls:

- `--test-cmd "<command>"` when auto-detection is wrong.
- `--timeout <ms>` per mutant (default 30000).
- `--max-mutants <n>` to bound runtime.
- `--fail-under <n>` to make the command exit non-zero below a score.

Run a small sample first when the repository is large. Tell the user the
estimated cost before launching a long run.

### 4. Read the report

Open `.lie-detector/report.md` for the human summary and
`.lie-detector/report.json` for exact numbers. The report contains:

- coverage and mutation score side by side;
- survived mutants with the changed expression;
- quick findings ranked by test;
- the weakest tests;
- a suggested test skeleton.

Use `references/report-format.md` when you need the JSON fields.

### 5. Interpret, do not just repeat numbers

Use this order:

1. **Coverage high, mutation low** → tests execute code but do not verify it.
   This is the core finding.
2. **Survived mutants in one area** → missing edge case or missing assertion.
   Group them by behavior, not by line number.
3. **Quick findings** → structural test smells. A test with no assertion cannot
   kill a mutant even if it runs every line.
4. **Equivalent mutants** → some survivors are semantically identical to the
   original. Mark them as likely equivalent; do not demand a test for them.

A mutation score is evidence, not a grade. A 40% score in a glue-code module may
be acceptable; a 40% score in a pricing or auth module is not.

### 6. Suggest strengthened tests

For the top 3 findings, show:

- the behavior that is untested;
- a minimal test that would kill the mutant(s);
- the assertion that makes it meaningful;
- any fixture or edge case the user must decide on.

Prefer one strong test over ten shallow ones. Do not suggest
`expect(result).toBeDefined()` as a fix.

After showing the suggestion, ask for approval before editing files. When
approved, make the smallest edit that adds the assertion and re-run the audit.

### 7. Close the loop

Re-run the same scope after approved changes. Report the before/after mutation
score and which mutants are now killed. If the score did not move, say so and
explain why.

## Output format

Keep the final answer short:

```text
Coverage: 100% · Mutation: 12% (3/25 killed)
Quick findings: 6

Top gaps
1. src/pricing.ts:42 — discount branch is never asserted.
2. test/pricing.test.ts:18 — test only checks that the function was called.
3. src/auth.ts:77 — boundary `>` is untested at the threshold.

Suggested next test
[one minimal test sketch]

I have not modified any files. Want me to add the first test and re-run?
```

## Safety and limits

- Local-first: no API keys, no telemetry, no network calls.
- No commits, pushes, or branch operations.
- Mutation runs are sequential in this MVP; no parallel workers.
- TypeScript/JavaScript via vitest or jest; Python via pytest. Other runners
  need `--test-cmd`.
- Stryker and mutmut are not bundled; this skill uses its own small mutator.
- A timeout counts as a killed mutant. An error is reported separately.
- Files can be excluded with a `lie-detector-ignore` comment on the line or the
  line above.

## References

- `references/quick-patterns.md` — what each static pattern means and its
  false-positive caveats.
- `references/mutation-operators.md` — operator list, diff scoping, timeouts.
- `references/report-format.md` — Markdown and JSON report fields.
- `references/troubleshooting.md` — detection failures, slow runs, restore.
