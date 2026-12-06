import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join, resolve } from "node:path";
import type { Mutant } from "./mutators/types.js";
import { RestoreManager } from "./restore.js";

export type MutantStatus = "killed" | "survived" | "timeout" | "error";

export interface MutantRunResult {
  mutant: Mutant;
  status: MutantStatus;
  durationMs: number;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  error?: string;
}

export interface RunOptions {
  cwd: string;
  testCommand: string;
  timeoutMs?: number;
  maxMutants?: number;
  restoreManager?: RestoreManager;
  onProgress?: (result: MutantRunResult, index: number, total: number) => void;
}

function truncate(value: string | undefined, limit = 4_000): string {
  if (!value) return "";
  const trimmed = value.trim();
  return trimmed.length <= limit ? trimmed : `${trimmed.slice(0, limit)}\n…`;
}

function findUp(start: string, name: string): string | null {
  let current = resolve(start);
  for (;;) {
    const candidate = join(current, name);
    if (existsSync(candidate)) return candidate;
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

function testEnv(cwd: string, extraBin?: string): NodeJS.ProcessEnv {
  const bins = [
    extraBin,
    findUp(cwd, "node_modules/.bin"),
    join(cwd, "node_modules", ".bin"),
  ].filter((value): value is string => Boolean(value));

  return {
    ...process.env,
    PATH: [...bins, process.env.PATH ?? ""].filter(Boolean).join(delimiter),
  };
}

export function detectTestCommand(cwd: string, lang: "ts" | "py"): string {
  if (lang === "py") {
    return "python3 -m pytest -q";
  }

  const packageJsonPath = findUp(cwd, "package.json");
  if (packageJsonPath) {
    try {
      const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
        scripts?: Record<string, string>;
      };
      if (packageJson.scripts?.test) return "npm test";
    } catch {
      // Fall through to config detection.
    }
  }

  for (const config of ["vitest.config.ts", "vitest.config.js", "vitest.config.mjs"]) {
    if (findUp(cwd, config)) {
      const bin = findUp(cwd, "node_modules/.bin/vitest");
      return bin ? `"${bin}" run` : "npx --no-install vitest run";
    }
  }
  for (const config of ["jest.config.js", "jest.config.ts", "jest.config.cjs"]) {
    if (findUp(cwd, config)) {
      const bin = findUp(cwd, "node_modules/.bin/jest");
      return bin ? `"${bin}" --runInBand` : "npx --no-install jest --runInBand";
    }
  }

  throw new Error(
    "Could not detect a test command. Add a package.json test script or pass --test-cmd.",
  );
}

function resolveMutantPath(cwd: string, file: string): string {
  return isAbsolute(file) ? file : join(cwd, file);
}

export function runMutants(mutants: Mutant[], options: RunOptions): MutantRunResult[] {
  const cwd = resolve(options.cwd);
  const manager =
    options.restoreManager ?? new RestoreManager(join(cwd, ".lie-detector", "backup"));
  const timeoutMs = options.timeoutMs ?? 30_000;
  const selected =
    options.maxMutants && options.maxMutants > 0
      ? mutants.slice(0, options.maxMutants)
      : mutants;

  const results: MutantRunResult[] = [];
  const env = testEnv(cwd);

  for (const [index, mutant] of selected.entries()) {
    const filePath = resolveMutantPath(cwd, mutant.file);
    const started = Date.now();

    try {
      manager.backup(filePath);
      writeFileSync(filePath, mutant.mutatedSource, "utf8");

      const child = spawnSync(options.testCommand, {
        cwd,
        shell: true,
        timeout: timeoutMs,
        encoding: "utf8",
        env,
        maxBuffer: 10 * 1024 * 1024,
      });

      const timedOut =
        (child.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT" ||
        (child.status === null && child.signal === "SIGTERM");

      let status: MutantStatus;
      if (timedOut) status = "timeout";
      else if (child.status === 0) status = "survived";
      else status = "killed";

      const result: MutantRunResult = {
        mutant,
        status,
        durationMs: Date.now() - started,
        exitCode: child.status,
        signal: child.signal,
        stdout: truncate(child.stdout),
        stderr: truncate(child.stderr),
        error: child.error?.message,
      };
      results.push(result);
      options.onProgress?.(result, index, selected.length);
    } catch (error) {
      const result: MutantRunResult = {
        mutant,
        status: "error",
        durationMs: Date.now() - started,
        exitCode: null,
        signal: null,
        stdout: "",
        stderr: "",
        error: error instanceof Error ? error.message : String(error),
      };
      results.push(result);
      options.onProgress?.(result, index, selected.length);
    } finally {
      manager.restore(filePath);
    }
  }

  // A final safety net: never leave a mutated file behind, even if the loop
  // was interrupted between backup and restore.
  manager.restoreAll();
  return results;
}
