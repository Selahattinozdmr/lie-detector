import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mutatePy } from "../src/mutators/py.js";

describe("mutatePy", () => {
  it("runs the Python mutator and returns mutants for changed lines", () => {
    const dir = mkdtempSync(join(tmpdir(), "lie-detector-py-"));
    try {
      const file = join(dir, "calc.py");
      writeFileSync(file, "def is_positive(n):\n    return n > 0\n");

      const mutants = mutatePy(file, { lines: new Set([2]) });

      expect(mutants.map((m) => m.operator).sort()).toEqual([
        "0 -> 1",
        "> -> >=",
        "return -> None",
      ]);
      expect(mutants.every((m) => m.line === 2)).toBe(true);
      expect(mutants.some((m) => m.mutatedSource.includes("n >= 0"))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
