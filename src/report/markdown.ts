import type { ReportData } from "./types.js";

function formatPercent(value: number | null): string {
  if (value === null) return "n/a";
  return Number.isInteger(value) ? `${value}%` : `${value.toFixed(1)}%`;
}

function escapeCell(value: string): string {
  return value.replaceAll("|", "\\|").replaceAll("\n", " ");
}

function suggestedSkeleton(report: ReportData, survivor: ReportData["mutants"][number] | undefined): string {
  const location = survivor ? `${survivor.mutant.file}:${survivor.mutant.line}` : "the changed behavior";
  if (report.language === "py") {
    return [
      "```python",
      "def test_covers_changed_behavior():",
      "    # Arrange: build the smallest input that reaches the changed branch.",
      "    result = call_the_function(...)",
      "",
      "    # Assert the actual value, not just that the call happened.",
      "    assert result == expected",
      "```",
      `Replace the placeholder with a real assertion for \`${location}\`.`,
    ].join("\n");
  }

  return [
    "```ts",
    'it("covers changed behavior", () => {',
    "  // Arrange: build the smallest input that reaches the changed branch.",
    "  const result = callTheFunction(...);",
    "",
    "  // Assert the actual value, not just that the call happened.",
    "  expect(result).toBe(expected);",
    "});",
    "```",
    `Replace the placeholder with a real assertion for \`${location}\`.`,
  ].join("\n");
}

export function renderMarkdown(report: ReportData): string {
  const survivors = report.mutants.filter((result) => result.status === "survived");
  const lines: string[] = [];

  lines.push("# Lie Detector Report");
  lines.push("");
  lines.push(
    `**Mode:** ${report.mode} · **Language:** ${report.language} · **Base:** ${
      report.base ?? (report.usedAll ? "all files" : "working tree")
    }`,
  );
  lines.push(`**Generated:** ${report.generatedAt}`);
  lines.push(`**Duration:** ${(report.durationMs / 1000).toFixed(2)}s`);
  if (report.testCommand) lines.push(`**Test command:** \`${report.testCommand}\``);
  lines.push("");

  lines.push("## Summary");
  lines.push("");
  lines.push("| Metric | Value |");
  lines.push("| --- | --- |");
  lines.push(`| Coverage | ${formatPercent(report.totals.coveragePercent)} |`);
  lines.push(
    `| Mutation score | ${formatPercent(report.totals.mutationScore)} (${report.totals.killed}/${report.totals.total} killed) |`,
  );
  lines.push(
    `| Mutants | ${report.totals.total} total · ${report.totals.killed} killed · ${report.totals.survived} survived · ${report.totals.timeout} timeout · ${report.totals.error} error |`,
  );
  lines.push(`| Quick findings | ${report.totals.quickFindings} |`);
  lines.push(`| Files analyzed | ${report.files.length} |`);
  lines.push("");

  if (
    report.totals.coveragePercent !== null &&
    report.totals.mutationScore !== null &&
    report.totals.coveragePercent - report.totals.mutationScore >= 30
  ) {
    lines.push(
      `> Coverage says ${formatPercent(report.totals.coveragePercent)}, but mutation score is ${formatPercent(
        report.totals.mutationScore,
      )}. The tests execute code without verifying enough of its behavior.`,
    );
    lines.push("");
  }

  lines.push("## Survived mutants");
  lines.push("");
  if (survivors.length === 0) {
    lines.push("No survived mutants. Either the tests are strong or no mutants were generated.");
    lines.push("");
  } else {
    for (const result of survivors) {
      const mutant = result.mutant;
      lines.push(`### \`${mutant.file}:${mutant.line}\``);
      lines.push("");
      lines.push(`- Operator: \`${mutant.operator}\``);
      lines.push(`- Status: ${result.status}`);
      lines.push("");
      lines.push("```diff");
      lines.push(`- ${mutant.original}`);
      lines.push(`+ ${mutant.replacement}`);
      lines.push("```");
      lines.push("");
    }
  }

  lines.push("## Quick findings");
  lines.push("");
  if (report.quickFindings.length === 0) {
    lines.push("No static test-quality findings.");
    lines.push("");
  } else {
    lines.push("| File | Line | Test | Pattern | Severity |");
    lines.push("| --- | ---: | --- | --- | --- |");
    for (const finding of report.quickFindings.slice(0, 50)) {
      lines.push(
        `| ${escapeCell(finding.file)} | ${finding.line} | ${escapeCell(finding.testName)} | ${finding.pattern} | ${finding.severity} |`,
      );
    }
    if (report.quickFindings.length > 50) {
      lines.push(`| … | | ${report.quickFindings.length - 50} more | | |`);
    }
    lines.push("");
  }

  lines.push("## Weakest tests");
  lines.push("");
  if (report.weakestTests.length === 0) {
    lines.push("No test-level findings to rank.");
    lines.push("");
  } else {
    lines.push("| Test | File | Findings | Patterns |");
    lines.push("| --- | --- | ---: | --- |");
    for (const test of report.weakestTests) {
      lines.push(
        `| ${escapeCell(test.testName)} | ${escapeCell(test.file)}:${test.line} | ${test.findings} | ${test.patterns.join(", ")} |`,
      );
    }
    lines.push("");
  }

  lines.push("## Suggested test skeleton");
  lines.push("");
  lines.push(suggestedSkeleton(report, survivors[0]));
  lines.push("");

  lines.push("## Files");
  lines.push("");
  for (const file of report.files) lines.push(`- \`${file}\``);
  lines.push("");
  lines.push(`Generated by lie-detector v${report.version}. Local-first; no source code left the machine.`);
  lines.push("");

  return lines.join("\n");
}
