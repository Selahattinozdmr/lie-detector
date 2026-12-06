import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderJson } from "./json.js";
import { renderMarkdown } from "./markdown.js";
import type { ReportData, ReportInput, WeakestTest } from "./types.js";

export { readCoverage } from "./coverage.js";
export { renderJson } from "./json.js";
export { renderMarkdown } from "./markdown.js";
export { renderTerminal } from "./terminal.js";
export type { CoverageInfo, ReportData, ReportInput, ReportTotals, WeakestTest } from "./types.js";

const VERSION = "0.1.0";

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function buildWeakestTests(input: ReportInput): WeakestTest[] {
  const groups = new Map<string, WeakestTest>();

  for (const finding of input.quickFindings) {
    const key = `${finding.file}:${finding.testName}`;
    const current = groups.get(key);
    if (current) {
      current.findings += 1;
      if (!current.patterns.includes(finding.pattern)) current.patterns.push(finding.pattern);
    } else {
      groups.set(key, {
        file: finding.file,
        line: finding.line,
        testName: finding.testName,
        findings: 1,
        patterns: [finding.pattern],
      });
    }
  }

  return [...groups.values()]
    .sort((a, b) => b.findings - a.findings || a.file.localeCompare(b.file))
    .slice(0, 10);
}

export function buildReport(input: ReportInput): ReportData {
  const killed = input.mutants.filter(
    (result) => result.status === "killed" || result.status === "timeout",
  ).length;
  const survived = input.mutants.filter((result) => result.status === "survived").length;
  const timeout = input.mutants.filter((result) => result.status === "timeout").length;
  const error = input.mutants.filter((result) => result.status === "error").length;
  const total = input.mutants.length;

  return {
    ...input,
    version: VERSION,
    generatedAt: new Date().toISOString(),
    totals: {
      total,
      killed,
      survived,
      timeout,
      error,
      mutationScore: total > 0 ? round((killed / total) * 100) : null,
      coveragePercent: input.coverage.percent,
      quickFindings: input.quickFindings.length,
    },
    weakestTests: buildWeakestTests(input),
  };
}

export function writeReport(
  report: ReportData,
  outputDir: string,
): { markdown: string; json: string } {
  mkdirSync(outputDir, { recursive: true });
  const markdownPath = join(outputDir, "report.md");
  const jsonPath = join(outputDir, "report.json");
  writeFileSync(markdownPath, renderMarkdown(report), "utf8");
  writeFileSync(jsonPath, renderJson(report), "utf8");
  return { markdown: markdownPath, json: jsonPath };
}

export function buildAndWrite(
  input: ReportInput,
  outputDir: string,
): { report: ReportData; markdown: string; json: string } {
  const report = buildReport(input);
  const paths = writeReport(report, outputDir);
  return { report, ...paths };
}


