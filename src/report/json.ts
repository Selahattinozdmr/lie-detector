import type { ReportData } from "./types.js";

export function renderJson(report: ReportData): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}
