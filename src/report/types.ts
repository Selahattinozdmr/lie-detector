import type { QuickFinding } from "../quick/types.js";
import type { MutantRunResult } from "../runner.js";

export interface CoverageInfo {
  percent: number | null;
  source: string | null;
}

export interface ReportInput {
  root: string;
  language: "ts" | "py";
  mode: "quick" | "mutation";
  base: string | null;
  usedAll: boolean;
  durationMs: number;
  testCommand: string | null;
  coverage: CoverageInfo;
  mutants: MutantRunResult[];
  quickFindings: QuickFinding[];
  files: string[];
}

export interface WeakestTest {
  file: string;
  line: number;
  testName: string;
  findings: number;
  patterns: string[];
}

export interface ReportTotals {
  total: number;
  killed: number;
  survived: number;
  timeout: number;
  error: number;
  mutationScore: number | null;
  coveragePercent: number | null;
  quickFindings: number;
}

export interface ReportData extends ReportInput {
  version: string;
  generatedAt: string;
  totals: ReportTotals;
  weakestTests: WeakestTest[];
}
