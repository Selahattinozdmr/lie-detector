import { execFileSync } from "node:child_process";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { QuickFinding } from "./types.js";

export function pythonQuickPath(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../../scripts/py/quick.py");
}

export function quickScanPy(filePath: string, cwd = process.cwd()): QuickFinding[] {
  const absolutePath = isAbsolute(filePath) ? filePath : join(cwd, filePath);
  const output = execFileSync("python3", [pythonQuickPath(), "--file", absolutePath], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 10 * 1024 * 1024,
  });
  const findings = JSON.parse(output) as QuickFinding[];
  const displayPath = isAbsolute(filePath) ? relative(cwd, filePath) : filePath;
  return findings.map((finding) => ({ ...finding, file: displayPath }));
}
