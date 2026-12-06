export type QuickPattern =
  | "no-assertion"
  | "tautology"
  | "self-comparison"
  | "snapshot-only"
  | "mock-only"
  | "weak-assertion"
  | "empty-test";

export interface QuickFinding {
  file: string;
  line: number;
  testName: string;
  pattern: QuickPattern;
  message: string;
  severity: "high" | "medium" | "low";
}
