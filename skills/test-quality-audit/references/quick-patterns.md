# Quick patterns

Quick mode is static: it never executes the test suite and never writes to source
files. It catches structural smells that make a test incapable of detecting a
regression.

| Pattern | What it sees | Example | Caveat |
| --- | --- | --- | --- |
| `no-assertion` | Test body has no `expect(...)`/`assert(...)` call | `it("adds", () => { add(1, 2); })` | A test may assert through a helper; check the helper before editing. |
| `tautology` | A literal is compared to itself | `expect(true).toBe(true)` / `assert True` | `expect(true).toBe(false)` is a real (if odd) assertion. |
| `self-comparison` | A value is compared to itself | `expect(x).toBe(x)` / `assert x == x` | Intentional identity checks are rare; confirm with the user. |
| `snapshot-only` | Every assertion is a snapshot | `expect(tree).toMatchSnapshot()` | Snapshot tests are useful for UI shape; they are weak for logic. |
| `mock-only` | Every assertion checks a mock call | `expect(fn).toHaveBeenCalled()` | Interaction tests are legitimate; pair with a value assertion when possible. |
| `weak-assertion` | Only existence/truthiness is asserted | `expect(x).toBeDefined()` / `assert x is not None` | Sometimes the contract really is "not None". |
| `empty-test` | Python test body is only `pass` | `def test_x(): pass` | A placeholder may be intentional; flag it, do not delete it. |

## Python-specific notes

- `pytest.raises(...)` counts as an assertion.
- `mock.assert_called_once()` is treated as a mock assertion, not a value
  assertion.
- `unittest` helpers such as `self.assertEqual(...)` count as value assertions.
- A test with only `mock.assert_called_once()` is `mock-only`, not
  `no-assertion`.

## TypeScript/JavaScript notes

- `test(...)` and `it(...)` are recognized, including `.only`, `.skip`, and
  `.concurrent`.
- `expect(...).not.toBe(...)` is handled.
- Nested `expect` calls inside a callback may not be parsed by the lightweight
  matcher extraction; absence of a finding is not proof of a good test.
- `assert(...)` from Node's `node:assert` counts as an assertion.
