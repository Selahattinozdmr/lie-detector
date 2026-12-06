import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { CoverageInfo } from "./types.js";

function percentage(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function readJson(filePath: string): unknown | null {
  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
  } catch {
    return null;
  }
}

export function readCoverage(root: string): CoverageInfo {
  const candidates = [
    "coverage/coverage-summary.json",
    "coverage-summary.json",
    "coverage.json",
    "coverage/coverage.json",
  ];

  for (const relativePath of candidates) {
    const filePath = join(root, relativePath);
    if (!existsSync(filePath)) continue;

    const data = readJson(filePath);
    if (!data || typeof data !== "object") continue;
    const record = data as Record<string, any>;

    const istanbulTotal = record.total;
    if (istanbulTotal && typeof istanbulTotal === "object") {
      const percent =
        percentage(istanbulTotal.lines?.pct) ??
        percentage(istanbulTotal.statements?.pct) ??
        percentage(istanbulTotal.branches?.pct) ??
        percentage(istanbulTotal.functions?.pct);
      if (percent !== null) return { percent, source: relativePath };
    }

    const pythonTotal = record.totals;
    if (pythonTotal && typeof pythonTotal === "object") {
      const percent =
        percentage(pythonTotal.percent_covered) ??
        percentage(pythonTotal.percent_covered_display);
      if (percent !== null) return { percent, source: relativePath };
    }
  }

  return { percent: null, source: null };
}
