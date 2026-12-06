# Contributing

Thanks for improving Lie Detector. This project is local-first and deliberately
small; keep changes focused.

## Setup

```bash
git clone https://github.com/Selahattinozdmr/lie-detector
cd lie-detector
npm install
npm run build
```

## Before opening a PR

Run all checks:

```bash
npm test
npm run test:py
npm run e2e
```

`npm run e2e` builds the CLI, runs both demos, checks coverage and mutation
thresholds, enforces the 60-second limit, and verifies that source files are
restored.

## Development rules

- Write a failing test before production code (TDD).
- Keep the built-in mutator small and predictable; new operators need tests.
- Never add network calls, telemetry, API keys, or LLM calls to the CLI.
- Do not commit, push, or change Git state from the CLI.
- Any code path that writes a source file must restore it in `finally` and on
  `SIGINT`/`SIGTERM`, and must be covered by a restore test.
- Keep reports deterministic enough to test; timestamps may vary.
- Update `CHANGELOG.md` for user-visible changes.
- If you change demo scores, update the README with real output, not estimates.

## Skill changes

`skills/test-quality-audit/SKILL.md` must stay under 200 lines. Put detailed
material in `skills/test-quality-audit/references/` and link it from the skill.

## Reporting bugs

Include:

- operating system and Node/Python versions;
- the command you ran;
- whether the project uses Vitest, Jest, pytest, or a custom command;
- the relevant part of `.lie-detector/report.json`;
- whether any source file was left modified (and the backup path if so).

Do not include secrets or proprietary source in public issues.

## License

By contributing, you agree that your contribution is licensed under the MIT
License.
