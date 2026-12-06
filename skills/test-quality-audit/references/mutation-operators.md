# Mutation operators

The MVP mutator is intentionally small. It favors speed and predictable output
over exhaustive coverage.

## TypeScript/JavaScript

| Original | Mutant |
| --- | --- |
| `<` | `<=` |
| `>` | `>=` |
| `<=` | `<` |
| `>=` | `>` |
| `===` | `!==` |
| `!==` | `===` |
| `==` | `!=` |
| `!=` | `==` |
| `+` | `-` |
| `-` | `+` |
| `*` | `/` |
| `/` | `*` |
| `%` | `*` |
| `&&` | `||` |
| `||` | `&&` |
| `return expr` | `return undefined` |
| `if (cond)` | `if (!(cond))` |
| string literal | `""` (or a non-empty marker when already empty) |
| boolean literal | flipped |
| numeric literal | `0` → `1`, non-zero → `0` |

Only nodes whose start line is in the selected diff are mutated. Use `--all` to
scan every source line.

## Python

The same operator families, implemented with `ast`:

- comparisons (`<`, `<=`, `>`, `>=`, `==`, `!=`, `is`, `in`);
- boolean operators (`and`, `or`);
- arithmetic (`+`, `-`, `*`, `/`, `//`, `%`);
- `return expr` → `return None`;
- `if`/ternary condition negation;
- string, boolean, and numeric constants.

Python mutants are generated with `ast.unparse`, so comments and some formatting
are not preserved in the temporary mutated file. The original file is always
restored byte-for-byte from the backup.

## Diff scoping

- Default base: `merge-base origin/main`, then `origin/master`, then `HEAD~1`,
  then `HEAD` if the repository has a single commit.
- `--base <ref>` chooses an explicit base.
- `--all` ignores the diff and scans the whole project.
- Untracked files are included with all lines marked as changed.

## Ignore marker

Put `lie-detector-ignore` on the line or the line above to skip a node:

```ts
// lie-detector-ignore
return Date.now() > expiresAt;
```

## Result semantics

| Status | Meaning |
| --- | --- |
| `killed` | The test suite failed while the mutant was active. |
| `survived` | The suite passed; the behavior is not covered by an assertion. |
| `timeout` | The suite exceeded `--timeout`; counted as killed. |
| `error` | The runner failed before a meaningful test result; reported separately. |

Timeouts are counted as killed because a hanging test is a detectable reaction,
but the report keeps the timeout count visible.
