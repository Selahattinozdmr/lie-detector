import { execFileSync } from "node:child_process";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Mutant } from "./types.js";

export interface MutatePyOptions {
  lines?: Set<number>;
  cwd?: string;
  maxMutants?: number;
}

interface RawPythonMutant {
  id: string;
  file: string;
  line: number;
  column: number;
  operator: string;
  original: string;
  replacement: string;
  mutatedSource: string;
}

export function pythonMutatorPath(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../../scripts/py/mutate.py");
}

export function mutatePy(filePath: string, options: MutatePyOptions = {}): Mutant[] {
  const cwd = options.cwd ?? process.cwd();
  const absolutePath = isAbsolute(filePath) ? filePath : join(cwd, filePath);
  const args = [pythonMutatorPath(), "--file", absolutePath];

  if (options.lines && options.lines.size > 0) {
    args.push("--lines", [...options.lines].sort((a, b) => a - b).join(","));
  }
  if (options.maxMutants && options.maxMutants > 0) {
    args.push("--max", String(options.maxMutants));
  }

  const output = execFileSync("python3", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 10 * 1024 * 1024,
  });

  const raw = JSON.parse(output) as RawPythonMutant[];
  const displayPath = isAbsolute(filePath) ? relative(cwd, filePath) : filePath;
  return raw.map((mutant) => ({
    id: mutant.id,
    file: displayPath,
    line: mutant.line,
    column: mutant.column,
    operator: mutant.operator,
    original: mutant.original,
    replacement: mutant.replacement,
    mutatedSource: mutant.mutatedSource,
  }));
}
