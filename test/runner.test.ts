import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RestoreManager } from "../src/restore.js";
import { runMutants } from "../src/runner.js";
import type { Mutant } from "../src/mutators/types.js";

const ORIGINAL = "export function add(a: number, b: number) { return a + b; }\n";

function mutant(id: string, source: string): Mutant {
  return {
    id,
    file: "src/value.ts",
    line: 1,
    column: 1,
    operator: "test",
    original: "a + b",
    replacement: "a - b",
    mutatedSource: source,
  };
}

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" });
}

function fixture(): string {
  const dir = mkdtempSync(join(tmpdir(), "lie-detector-runner-"));
  git(dir, ["init", "-q"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  git(dir, ["config", "user.name", "Test"]);
  mkdirSync(join(dir, "src"), { recursive: true });
  writeFileSync(join(dir, ".gitignore"), ".lie-detector/\n");
  writeFileSync(join(dir, "src", "value.ts"), ORIGINAL);
  writeFileSync(
    join(dir, "verify.mjs"),
    [
      "import { readFileSync } from 'node:fs';",
      "const source = readFileSync('src/value.ts', 'utf8');",
      "process.exit(source.includes('a - b') ? 1 : 0);",
    ].join("\n"),
  );
  git(dir, ["add", "."]);
  git(dir, ["commit", "-qm", "fixture"]);
  return dir;
}

describe("RestoreManager", () => {
  it("backs up and restores file contents", () => {
    const dir = mkdtempSync(join(tmpdir(), "lie-detector-restore-"));
    try {
      const file = join(dir, "value.ts");
      writeFileSync(file, ORIGINAL);
      const manager = new RestoreManager(join(dir, ".lie-detector", "backup"));

      manager.backup(file);
      writeFileSync(file, "broken\n");
      manager.restoreAll();
      manager.restoreAll();

      expect(readFileSync(file, "utf8")).toBe(ORIGINAL);
      expect(existsSync(join(dir, ".lie-detector", "backup", "value.ts.bak"))).toBe(true);
      expect(readFileSync(join(dir, ".lie-detector", "backup", "value.ts.bak"), "utf8")).toBe(ORIGINAL);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("runMutants", () => {
  it("marks failed mutants killed, passing mutants survived, and restores the tree", () => {
    const dir = fixture();
    try {
      const manager = new RestoreManager(join(dir, ".lie-detector", "backup"));
      const results = runMutants(
        [
          mutant("killed", "export function add(a: number, b: number) { return a - b; }\n"),
          mutant("survived", ORIGINAL),
        ],
        {
          cwd: dir,
          testCommand: "node verify.mjs",
          timeoutMs: 5_000,
          restoreManager: manager,
        },
      );

      expect(results.map((result) => result.status)).toEqual(["killed", "survived"]);
      expect(readFileSync(join(dir, "src", "value.ts"), "utf8")).toBe(ORIGINAL);
      expect(git(dir, ["status", "--porcelain"]).trim()).toBe("");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("restores the file after a mutant timeout", () => {
    const dir = fixture();
    try {
      const manager = new RestoreManager(join(dir, ".lie-detector", "backup"));
      const results = runMutants(
        [mutant("timeout", "export function add(a: number, b: number) { return a - b; }\n")],
        {
          cwd: dir,
          testCommand: "node -e \"setTimeout(() => {}, 5000)\"",
          timeoutMs: 100,
          restoreManager: manager,
        },
      );

      expect(results[0].status).toBe("timeout");
      expect(readFileSync(join(dir, "src", "value.ts"), "utf8")).toBe(ORIGINAL);
      expect(git(dir, ["status", "--porcelain"]).trim()).toBe("");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("respects maxMutants", () => {
    const dir = fixture();
    try {
      const results = runMutants(
        [
          mutant("one", "export function add(a: number, b: number) { return a - b; }\n"),
          mutant("two", "export function add(a: number, b: number) { return a - b; }\n"),
        ],
        {
          cwd: dir,
          testCommand: "node verify.mjs",
          timeoutMs: 5_000,
          maxMutants: 1,
        },
      );

      expect(results).toHaveLength(1);
      expect(readFileSync(join(dir, "src", "value.ts"), "utf8")).toBe(ORIGINAL);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
