#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { resolveDiff, resolveLanguage } from "./diff.js";
import { mutatePy } from "./mutators/py.js";
import { mutateTs } from "./mutators/ts.js";
import type { Mutant } from "./mutators/types.js";
import { quickScanPy } from "./quick/py.js";
import { quickScanTs } from "./quick/ts.js";
import type { QuickFinding } from "./quick/types.js";
import {
  buildAndWrite,
  readCoverage,
  renderJson,
  renderTerminal,
} from "./report/index.js";
import { RestoreManager } from "./restore.js";
import { detectTestCommand, runMutants } from "./runner.js";
import type { MutantRunResult } from "./runner.js";

const VERSION = "0.1.0";

interface Options {
  quick: boolean;
  all: boolean;
  base?: string;
  lang: "ts" | "py" | "auto";
  json: boolean;
  failUnder?: number;
  testCmd?: string;
  maxMutants: number;
  timeoutMs: number;
  root: string;
}

function usage(): string {
  return `lie-detector ${VERSION}

Find tests that pass but don't test anything.

Usage:
  lie-detector [options]

Options:
  --quick              Statically analyze tests without running mutants
  --base <ref>         Git ref to diff against (default: merge-base origin/main, then HEAD~1)
  --all                Analyze all source files instead of a diff
  --lang <ts|py>       Force language adapter (default: auto)
  --json               Print JSON report to stdout
  --fail-under <n>     Exit non-zero when mutation score is below n
  --test-cmd <cmd>     Override the test command
  --max-mutants <n>    Maximum mutants to run (default: 50)
  --timeout <ms>       Timeout per mutant (default: 30000)
  --root <dir>         Project root (default: current directory)
  --help               Show this help
  --version            Show version

Examples:
  lie-detector --all --lang ts
  lie-detector --base origin/main --fail-under 40
  lie-detector --quick --json
`;
}

function value(args: string[], index: number, flag: string): string {
  const next = args[index + 1];
  if (!next || next.startsWith("--")) throw new Error(`${flag} requires a value`);
  return next;
}

function parseNumber(raw: string, flag: string): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${flag} must be a non-negative number`);
  }
  return value;
}

function parseArgs(args: string[]): Options | "help" | "version" {
  const options: Options = {
    quick: false,
    all: false,
    lang: "auto",
    json: false,
    maxMutants: 50,
    timeoutMs: 30_000,
    root: process.cwd(),
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    switch (arg) {
      case "--help":
      case "-h":
        return "help";
      case "--version":
      case "-v":
        return "version";
      case "--quick":
        options.quick = true;
        break;
      case "--all":
        options.all = true;
        break;
      case "--json":
        options.json = true;
        break;
      case "--base":
        options.base = value(args, index, arg);
        index += 1;
        break;
      case "--lang": {
        const lang = value(args, index, arg);
        if (lang !== "ts" && lang !== "py" && lang !== "auto") {
          throw new Error("--lang must be ts, py, or auto");
        }
        options.lang = lang;
        index += 1;
        break;
      }
      case "--fail-under":
        options.failUnder = parseNumber(value(args, index, arg), arg);
        index += 1;
        break;
      case "--test-cmd":
        options.testCmd = value(args, index, arg);
        index += 1;
        break;
      case "--max-mutants":
        options.maxMutants = Math.floor(parseNumber(value(args, index, arg), arg));
        index += 1;
        break;
      case "--timeout":
        options.timeoutMs = Math.floor(parseNumber(value(args, index, arg), arg));
        index += 1;
        break;
      case "--root":
        options.root = resolve(value(args, index, arg));
        index += 1;
        break;
      default:
        if (arg.startsWith("--base=")) {
          options.base = arg.slice("--base=".length);
        } else if (arg.startsWith("--lang=")) {
          const lang = arg.slice("--lang=".length);
          if (lang !== "ts" && lang !== "py" && lang !== "auto") {
            throw new Error("--lang must be ts, py, or auto");
          }
          options.lang = lang;
        } else if (arg.startsWith("--fail-under=")) {
          options.failUnder = parseNumber(arg.slice("--fail-under=".length), "--fail-under");
        } else if (arg.startsWith("--max-mutants=")) {
          options.maxMutants = Math.floor(
            parseNumber(arg.slice("--max-mutants=".length), "--max-mutants"),
          );
        } else if (arg.startsWith("--timeout=")) {
          options.timeoutMs = Math.floor(parseNumber(arg.slice("--timeout=".length), "--timeout"));
        } else if (arg.startsWith("-")) {
          throw new Error(`Unknown option: ${arg}`);
        } else {
          throw new Error(`Unexpected argument: ${arg}`);
        }
    }
  }

  return options;
}

function matchesLanguage(filePath: string, lang: "ts" | "py"): boolean {
  if (lang === "py") return filePath.endsWith(".py");
  if (filePath.endsWith(".d.ts")) return false;
  return /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(filePath);
}

function collectQuickFindings(
  root: string,
  files: { path: string; isTest: boolean }[],
  lang: "ts" | "py",
): QuickFinding[] {
  const findings: QuickFinding[] = [];

  for (const file of files) {
    if (!file.isTest || !matchesLanguage(file.path, lang)) continue;
    const fullPath = join(root, file.path);
    try {
      if (lang === "py") {
        findings.push(...quickScanPy(fullPath, root));
      } else {
        findings.push(...quickScanTs(readFileSync(fullPath, "utf8"), file.path));
      }
    } catch (error) {
      process.stderr.write(
        `lie-detector: skipped quick scan for ${file.path}: ${
          error instanceof Error ? error.message : String(error)
        }\n`,
      );
    }
  }

  return findings;
}

function collectMutants(
  root: string,
  files: { path: string; lines: Set<number> }[],
  lang: "ts" | "py",
  usedAll: boolean,
  maxMutants: number,
): Mutant[] {
  const mutants: Mutant[] = [];

  for (const file of files) {
    if (mutants.length >= maxMutants) break;
    const fullPath = join(root, file.path);
    const lines = usedAll ? undefined : file.lines;
    const remaining = maxMutants - mutants.length;

    try {
      if (lang === "py") {
        mutants.push(...mutatePy(file.path, { cwd: root, lines, maxMutants: remaining }));
      } else {
        const source = readFileSync(fullPath, "utf8");
        const generated = mutateTs(source, { file: file.path, lines });
        mutants.push(...generated.slice(0, remaining));
      }
    } catch (error) {
      process.stderr.write(
        `lie-detector: skipped mutant generation for ${file.path}: ${
          error instanceof Error ? error.message : String(error)
        }\n`,
      );
    }
  }

  return mutants.slice(0, maxMutants);
}

async function main(): Promise<void> {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed === "help") {
    process.stdout.write(usage());
    return;
  }
  if (parsed === "version") {
    process.stdout.write(`${VERSION}\n`);
    return;
  }

  const options = parsed;
  const started = Date.now();
  const root = resolve(options.root);

  const diff = resolveDiff(root, {
    base: options.base,
    all: options.all,
    lang: options.lang,
  });
  const language = resolveLanguage(diff.files, options.lang);
  const sourceFiles = diff.sourceFiles.filter((file) => matchesLanguage(file.path, language));
  const testFiles = diff.testFiles.filter((file) => matchesLanguage(file.path, language));

  if (sourceFiles.length === 0) {
    throw new Error(
      `No ${language} source files found. Try --all, or check --base / --lang.${" "}`,
    );
  }

  const quickFindings = collectQuickFindings(root, diff.files, language);
  let mutants: Mutant[] = [];
  let runResults: MutantRunResult[] = [];
  let testCommand: string | null = null;
  let restoreManager: RestoreManager | null = null;

  if (!options.quick) {
    mutants = collectMutants(root, sourceFiles, language, diff.usedAll, options.maxMutants);
    if (mutants.length > 0) {
      testCommand = options.testCmd ?? detectTestCommand(root, language);
      restoreManager = new RestoreManager(join(root, ".lie-detector", "backup"));
      restoreManager.installSignalHandlers();

      try {
        runResults = runMutants(mutants, {
          cwd: root,
          testCommand,
          timeoutMs: options.timeoutMs,
          maxMutants: options.maxMutants,
          restoreManager,
          onProgress: (result, index, total) => {
            if (options.json) return;
            process.stderr.write(
              `\r[${index + 1}/${total}] ${result.status} ${result.mutant.file}:${result.mutant.line}   `,
            );
          },
        });
      } finally {
        restoreManager.dispose();
        if (!options.json) process.stderr.write("\n");
      }
    }
  }

  const coverage = readCoverage(root);
  const outputDir = join(root, ".lie-detector");
  const { report } = buildAndWrite(
    {
      root,
      language,
      mode: options.quick ? "quick" : "mutation",
      base: diff.base,
      usedAll: diff.usedAll,
      durationMs: Date.now() - started,
      testCommand,
      coverage,
      mutants: runResults,
      quickFindings,
      files: diff.files.map((file) => file.path),
    },
    outputDir,
  );

  if (options.json) {
    process.stdout.write(renderJson(report));
  } else {
    process.stdout.write(renderTerminal(report));
  }

  if (
    options.failUnder !== undefined &&
    report.totals.mutationScore !== null &&
    report.totals.mutationScore < options.failUnder
  ) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `lie-detector: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
