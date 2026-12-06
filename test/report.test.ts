import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildReport, renderJson, renderMarkdown, writeReport } from "../src/report/index.js";
import { readCoverage } from "../src/report/coverage.js";
import type { MutantRunResult } from "../src/runner.js";
import type { QuickFinding } from "../src/quick/types.js";

function mutantResult(
  id: string,
  status: MutantRunResult["status"],
  operator = "> -> >=",
): MutantRunResult {
  return {
    mutant: {
      id,
      file: "src/calculator.ts",
      line: 2,
      column: 12,
      operator,
      original: ">",
      replacement: ">=",
      mutatedSource: "export function isPositive(n: number) { return n >= 0; }\n",
    },
    status,
    durationMs: 120,
    exitCode: status === "survived" ? 0 : 1,
    signal: null,
    stdout: "",
    stderr: "",
  };
}

const quickFinding: QuickFinding = {
  file: "test/calculator.test.ts",
  line: 3,
  testName: "adds numbers",
  pattern: "tautology",
  message: "Assertion compares a literal to itself.",
  severity: "high",
};

describe("buildReport", () => {
  it("computes mutation score, coverage, and weakest tests", () => {
    const report = buildReport({
      root: "/tmp/demo",
      language: "ts",
      mode: "mutation",
      base: null,
      usedAll: true,
      durationMs: 1_500,
      testCommand: "npm test",
      coverage: { percent: 100, source: "coverage/coverage-summary.json" },
      mutants: [mutantResult("a", "killed"), mutantResult("b", "survived")],
      quickFindings: [quickFinding],
      files: ["src/calculator.ts", "test/calculator.test.ts"],
    });

    expect(report.totals.total).toBe(2);
    expect(report.totals.killed).toBe(1);
    expect(report.totals.survived).toBe(1);
    expect(report.totals.mutationScore).toBe(50);
    expect(report.totals.coveragePercent).toBe(100);
    expect(report.weakestTests[0].testName).toBe("adds numbers");
  });
});

describe("renderMarkdown", () => {
  it("shows coverage, mutation score, survived mutants, and quick findings", () => {
    const report = buildReport({
      root: "/tmp/demo",
      language: "ts",
      mode: "mutation",
      base: null,
      usedAll: true,
      durationMs: 1_500,
      testCommand: "npm test",
      coverage: { percent: 100, source: "coverage/coverage-summary.json" },
      mutants: [mutantResult("a", "killed"), mutantResult("b", "survived")],
      quickFindings: [quickFinding],
      files: ["src/calculator.ts", "test/calculator.test.ts"],
    });

    const markdown = renderMarkdown(report);

    expect(markdown).toContain("# Lie Detector Report");
    expect(markdown).toContain("| Coverage | 100% |");
    expect(markdown).toContain("| Mutation score | 50%");
    expect(markdown).toContain("> -> >=");
    expect(markdown).toContain("adds numbers");
    expect(markdown).toContain("tautology");
    expect(markdown).not.toContain("<script");
  });
});

describe("renderJson and writeReport", () => {
  it("serializes a stable JSON report and writes both files", () => {
    const dir = mkdtempSync(join(tmpdir(), "lie-detector-report-"));
    try {
      const report = buildReport({
        root: dir,
        language: "py",
        mode: "quick",
        base: null,
        usedAll: true,
        durationMs: 20,
        testCommand: null,
        coverage: { percent: null, source: null },
        mutants: [],
        quickFindings: [quickFinding],
        files: ["test_calculator.py"],
      });

      const json = renderJson(report);
      const parsed = JSON.parse(json) as { totals: { total: number }; quickFindings: unknown[] };
      expect(parsed.totals.total).toBe(0);
      expect(parsed.quickFindings).toHaveLength(1);

      const paths = writeReport(report, join(dir, ".lie-detector"));
      expect(readFileSync(paths.markdown, "utf8")).toContain("# Lie Detector Report");
      expect(JSON.parse(readFileSync(paths.json, "utf8")).totals.total).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("readCoverage", () => {
  it("reads istanbul coverage-summary.json", () => {
    const dir = mkdtempSync(join(tmpdir(), "lie-detector-cov-"));
    try {
      mkdirSync(join(dir, "coverage"), { recursive: true });
      writeFileSync(
        join(dir, "coverage", "coverage-summary.json"),
        JSON.stringify({ total: { lines: { pct: 100 }, statements: { pct: 100 } } }),
      );

      expect(readCoverage(dir)).toEqual({
        percent: 100,
        source: "coverage/coverage-summary.json",
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("reads coverage.py coverage.json", () => {
    const dir = mkdtempSync(join(tmpdir(), "lie-detector-covpy-"));
    try {
      writeFileSync(
        join(dir, "coverage.json"),
        JSON.stringify({ totals: { percent_covered: 87.5 } }),
      );

      expect(readCoverage(dir)).toEqual({ percent: 87.5, source: "coverage.json" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
