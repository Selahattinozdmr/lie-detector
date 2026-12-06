import type { ReportData } from "./types.js";

const colors = {
  bold: (value: string) => `\u001b[1m${value}\u001b[0m`,
  dim: (value: string) => `\u001b[2m${value}\u001b[0m`,
  green: (value: string) => `\u001b[32m${value}\u001b[0m`,
  yellow: (value: string) => `\u001b[33m${value}\u001b[0m`,
  red: (value: string) => `\u001b[31m${value}\u001b[0m`,
  cyan: (value: string) => `\u001b[36m${value}\u001b[0m`,
};

function pct(value: number | null): string {
  if (value === null) return "n/a";
  return Number.isInteger(value) ? `${value}%` : `${value.toFixed(1)}%`;
}

function scoreColor(score: number | null): (value: string) => string {
  if (score === null) return colors.dim;
  if (score >= 70) return colors.green;
  if (score >= 40) return colors.yellow;
  return colors.red;
}

export function renderTerminal(report: ReportData): string {
  const color = scoreColor(report.totals.mutationScore);
  const lines: string[] = [];

  lines.push("");
  lines.push(colors.bold("Lie Detector") + colors.dim(` — ${report.mode} · ${report.language}`));
  lines.push(
    `${colors.cyan("Coverage")} ${pct(report.totals.coveragePercent)}   ${colors.cyan(
      "Mutation",
    )} ${color(pct(report.totals.mutationScore))} ${colors.dim(
      `(${report.totals.killed}/${report.totals.total} killed)`,
    )}`,
  );
  lines.push(
    `${colors.dim("Survived")} ${report.totals.survived}   ${colors.dim("Timeout")} ${
      report.totals.timeout
    }   ${colors.dim("Quick findings")} ${report.totals.quickFindings}`,
  );
  lines.push(colors.dim(`Duration ${(report.durationMs / 1000).toFixed(2)}s`));
  lines.push("");
  lines.push(colors.dim("Reports: .lie-detector/report.md, .lie-detector/report.json"));
  lines.push("");

  return lines.join("\n");
}
