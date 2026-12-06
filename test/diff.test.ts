import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  collectAllFiles,
  isTestFile,
  parseUnifiedDiff,
  resolveDiff,
  resolveBase,
} from "../src/diff.js";

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" });
}

describe("parseUnifiedDiff", () => {
  it("returns added line numbers per file and ignores deleted lines", () => {
    const diff = [
      "diff --git a/src/math.ts b/src/math.ts",
      "--- a/src/math.ts",
      "+++ b/src/math.ts",
      "@@ -1,3 +1,4 @@",
      " const a = 1;",
      "+const b = 2;",
      " const c = 3;",
      "@@ -10,0 +12,2 @@",
      "+export function add(x: number, y: number) {",
      "+  return x + y;",
      "diff --git a/test/math.test.ts b/test/math.test.ts",
      "--- a/test/math.test.ts",
      "+++ b/test/math.test.ts",
      "@@ -1,0 +1,1 @@",
      "+it('adds', () => {});",
    ].join("\n");

    const files = parseUnifiedDiff(diff);

    expect(files).toHaveLength(2);
    expect(files[0].path).toBe("src/math.ts");
    expect([...files[0].lines].sort((a, b) => a - b)).toEqual([2, 12, 13]);
    expect(files[0].isTest).toBe(false);
    expect(files[1].path).toBe("test/math.test.ts");
    expect([...files[1].lines]).toEqual([1]);
    expect(files[1].isTest).toBe(true);
  });
});

describe("isTestFile", () => {
  it("recognizes common TypeScript and Python test paths", () => {
    expect(isTestFile("src/math.test.ts")).toBe(true);
    expect(isTestFile("src/math.spec.tsx")).toBe(true);
    expect(isTestFile("test/math.ts")).toBe(true);
    expect(isTestFile("tests/test_math.py")).toBe(true);
    expect(isTestFile("pkg/math_test.py")).toBe(true);
    expect(isTestFile("src/math.ts")).toBe(false);
    expect(isTestFile("scripts/mutate.py")).toBe(false);
  });
});

describe("resolveDiff", () => {
  it("finds changed files and lines against a git ref", () => {
    const dir = mkdtempSync(join(tmpdir(), "lie-detector-diff-"));
    try {
      git(dir, ["init", "-q"]);
      git(dir, ["config", "user.email", "test@example.com"]);
      git(dir, ["config", "user.name", "Test"]);
      mkdirSync(join(dir, "src"), { recursive: true });
      mkdirSync(join(dir, "test"), { recursive: true });
      writeFileSync(join(dir, "src", "math.ts"), "export const a = 1;\n");
      writeFileSync(join(dir, "test", "math.test.ts"), "it('a', () => {});\n");
      git(dir, ["add", "."]);
      git(dir, ["commit", "-qm", "init"]);

      writeFileSync(join(dir, "src", "math.ts"), "export const a = 1;\nexport const b = 2;\n");
      writeFileSync(join(dir, "test", "math.test.ts"), "it('a', () => {});\nit('b', () => {});\n");

      expect(resolveBase(dir)).toBe("HEAD");
      const result = resolveDiff(dir, { base: "HEAD", all: false, lang: "ts" });

      expect(result.base).toBe("HEAD");
      expect(result.usedAll).toBe(false);
      expect(result.sourceFiles.map((f) => f.path)).toEqual(["src/math.ts"]);
      expect([...result.sourceFiles[0].lines]).toEqual([2]);
      expect(result.testFiles.map((f) => f.path)).toEqual(["test/math.test.ts"]);
      expect([...result.testFiles[0].lines]).toEqual([2]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("falls back to all files when the repository has no commits", () => {
    const dir = mkdtempSync(join(tmpdir(), "lie-detector-nocommit-"));
    try {
      git(dir, ["init", "-q"]);
      mkdirSync(join(dir, "src"), { recursive: true });
      writeFileSync(join(dir, "src", "math.ts"), "export const a = 1;\n");

      const result = resolveDiff(dir, { all: false, lang: "ts" });

      expect(result.usedAll).toBe(true);
      expect(result.sourceFiles.map((f) => f.path)).toEqual(["src/math.ts"]);
      expect([...result.sourceFiles[0].lines]).toEqual([1]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("collects all TypeScript source files and skips noise directories", () => {
    const dir = mkdtempSync(join(tmpdir(), "lie-detector-all-"));
    try {
      mkdirSync(join(dir, "src"), { recursive: true });
      mkdirSync(join(dir, "node_modules", "x"), { recursive: true });
      writeFileSync(join(dir, "src", "math.ts"), "export const a = 1;\n");
      writeFileSync(join(dir, "src", "math.test.ts"), "it('a', () => {});\n");
      writeFileSync(join(dir, "node_modules", "x", "bad.ts"), "bad\n");

      const files = collectAllFiles(dir, "ts");

      expect(files.map((f) => f.path).sort()).toEqual(["src/math.test.ts", "src/math.ts"]);
      expect(files.find((f) => f.path === "src/math.ts")?.isTest).toBe(false);
      expect(files.find((f) => f.path === "src/math.test.ts")?.isTest).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
