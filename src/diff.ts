import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

export interface ChangedFile {
  path: string;
  lines: Set<number>;
  isTest: boolean;
}

export interface DiffResult {
  base: string | null;
  usedAll: boolean;
  files: ChangedFile[];
  sourceFiles: ChangedFile[];
  testFiles: ChangedFile[];
}

export interface DiffOptions {
  base?: string;
  all?: boolean;
  lang?: "ts" | "py" | "auto";
}

const NOISE_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "coverage",
  ".lie-detector",
  ".superpowers",
  "__pycache__",
  ".pytest_cache",
  ".venv",
  "venv",
  "build",
  ".mypy_cache",
  ".ruff_cache",
]);

function git(cwd: string, args: string[]): string | null {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

function hasHead(cwd: string): boolean {
  return git(cwd, ["rev-parse", "--verify", "--quiet", "HEAD"]) !== null;
}

export function resolveBase(cwd: string, explicit?: string): string | null {
  if (explicit) return explicit;

  for (const candidate of ["origin/main", "origin/master"]) {
    const base = git(cwd, ["merge-base", candidate, "HEAD"]);
    if (base) return base;
  }

  if (git(cwd, ["rev-parse", "--verify", "--quiet", "HEAD~1"])) {
    return "HEAD~1";
  }

  // A repository with a single commit has no HEAD~1. Diffing against HEAD
  // still isolates uncommitted work, which is the useful default.
  if (git(cwd, ["rev-parse", "--verify", "--quiet", "HEAD"])) {
    return "HEAD";
  }

  return null;
}

export function isTestFile(filePath: string): boolean {
  const p = filePath.replaceAll("\\", "/");
  if (/(^|\/)(__tests__|tests?)\//.test(p)) return true;
  if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(p)) return true;
  if (/(^|\/)test_.*\.py$/.test(p)) return true;
  if (/_test\.py$/.test(p)) return true;
  return false;
}

function normalizeDiffPath(raw: string): string | null {
  let p = raw.trim();
  if (p === "/dev/null") return null;
  if (p.startsWith('"') && p.endsWith('"')) p = p.slice(1, -1);
  p = p.replace(/^[ab]\//, "");
  p = p.replace(/^\.\//, "");
  return p || null;
}

export function parseUnifiedDiff(diffText: string): ChangedFile[] {
  const files = new Map<string, ChangedFile>();
  let current: ChangedFile | null = null;
  let newLine = 0;

  for (const line of diffText.split(/\r?\n/)) {
    if (line.startsWith("+++ ")) {
      const path = normalizeDiffPath(line.slice(4));
      if (!path) {
        current = null;
        continue;
      }
      current = files.get(path) ?? {
        path,
        lines: new Set<number>(),
        isTest: isTestFile(path),
      };
      files.set(path, current);
      continue;
    }

    if (line.startsWith("@@ ")) {
      const match = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
      if (match) newLine = Number.parseInt(match[1], 10);
      continue;
    }

    if (!current) continue;

    if (line.startsWith("+") && !line.startsWith("+++")) {
      current.lines.add(newLine);
      newLine += 1;
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      // Deleted line: does not advance the new-file line counter.
    } else if (line.startsWith(" ")) {
      newLine += 1;
    }
  }

  return [...files.values()].filter((file) => file.lines.size > 0);
}

function readAllLines(filePath: string): Set<number> {
  const content = readFileSync(filePath, "utf8");
  const parts = content.split(/\r?\n/);
  if (parts.length > 0 && parts[parts.length - 1] === "") parts.pop();
  const lines = new Set<number>();
  for (let i = 1; i <= parts.length; i += 1) lines.add(i);
  return lines;
}

function listUntracked(cwd: string): string[] {
  const out = git(cwd, ["ls-files", "--others", "--exclude-standard", "--", "."]);
  if (!out) return [];
  return out
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((p) => p.replace(/^\.\//, ""));
}

export function getChangedFiles(cwd: string, base: string | null): ChangedFile[] {
  const files = new Map<string, ChangedFile>();

  const diffBase = base ?? (hasHead(cwd) ? "HEAD" : null);
  if (diffBase) {
    const diff = git(cwd, ["diff", "--relative", "--unified=0", "--no-color", diffBase, "--", "."]);
    if (diff) {
      for (const file of parseUnifiedDiff(diff)) files.set(file.path, file);
    }
  }

  for (const path of listUntracked(cwd)) {
    const fullPath = join(cwd, path);
    if (!existsSync(fullPath) || !statSync(fullPath).isFile()) continue;
    const existing = files.get(path);
    if (existing) {
      for (const line of readAllLines(fullPath)) existing.lines.add(line);
    } else {
      files.set(path, {
        path,
        lines: readAllLines(fullPath),
        isTest: isTestFile(path),
      });
    }
  }

  return [...files.values()].sort((a, b) => a.path.localeCompare(b.path));
}

function hasSupportedExtension(filePath: string, lang: "ts" | "py" | "auto"): boolean {
  if (lang === "py") return filePath.endsWith(".py");
  if (filePath.endsWith(".d.ts")) return false;
  if (/^(vitest|vite|jest|webpack|rollup|tsup|eslint|prettier|playwright)\.config\./.test(filePath)) {
    return false;
  }
  if (lang === "ts") {
    return /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(filePath);
  }
  return filePath.endsWith(".py") || /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(filePath);
}

function walk(cwd: string, dir: string, lang: "ts" | "py" | "auto", out: string[]): void {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry.name.startsWith(".") && entry.name !== ".claude") {
      if (NOISE_DIRS.has(entry.name)) continue;
    }
    if (NOISE_DIRS.has(entry.name)) continue;

    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(cwd, full, lang, out);
    } else if (entry.isFile() && hasSupportedExtension(entry.name, lang)) {
      out.push(relative(cwd, full).split(sep).join("/"));
    }
  }
}

export function collectAllFiles(cwd: string, lang: "ts" | "py" | "auto"): ChangedFile[] {
  const paths: string[] = [];
  walk(cwd, cwd, lang, paths);

  return paths.sort().map((path) => {
    const fullPath = join(cwd, path);
    return {
      path,
      lines: readAllLines(fullPath),
      isTest: isTestFile(path),
    };
  });
}

function detectLanguage(files: ChangedFile[]): "ts" | "py" {
  let ts = 0;
  let py = 0;
  for (const file of files) {
    if (file.path.endsWith(".py")) py += 1;
    else ts += 1;
  }
  return py > 0 && ts === 0 ? "py" : "ts";
}

export function resolveDiff(cwd: string, options: DiffOptions = {}): DiffResult {
  const lang = options.lang ?? "auto";
  const base = options.all ? null : resolveBase(cwd, options.base);
  const noHistory = !hasHead(cwd);

  if (options.all || (base === null && noHistory)) {
    const files = collectAllFiles(cwd, lang);
    return {
      base: null,
      usedAll: true,
      files,
      sourceFiles: files.filter((file) => !file.isTest),
      testFiles: files.filter((file) => file.isTest),
    };
  }

  const files = getChangedFiles(cwd, base);
  return {
    base,
    usedAll: false,
    files,
    sourceFiles: files.filter((file) => !file.isTest),
    testFiles: files.filter((file) => file.isTest),
  };
}

export function resolveLanguage(files: ChangedFile[], requested: "ts" | "py" | "auto" = "auto"): "ts" | "py" {
  if (requested !== "auto") return requested;
  return detectLanguage(files);
}
