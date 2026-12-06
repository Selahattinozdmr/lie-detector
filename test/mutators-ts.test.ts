import { describe, expect, it } from "vitest";
import { mutateTs } from "../src/mutators/ts.js";

describe("mutateTs", () => {
  it("produces the expected operators and locations for changed lines", () => {
    const source = [
      "export function isPositive(n: number): boolean {",
      "  return n > 0;",
      "}",
    ].join("\n");

    const mutants = mutateTs(source, { file: "src/math.ts", lines: new Set([2]) });

    expect(mutants.map((m) => m.operator).sort()).toEqual([
      "0 -> 1",
      "> -> >=",
      "return -> undefined",
    ]);
    expect(mutants.every((m) => m.line === 2)).toBe(true);
    expect(mutants.find((m) => m.operator === "> -> >=")?.mutatedSource).toContain("n >= 0");
    expect(mutants.find((m) => m.operator === "return -> undefined")?.mutatedSource).toContain(
      "return undefined",
    );
  });

  it("only mutates lines in the provided diff set", () => {
    const source = [
      "export function classify(n: number): string {",
      "  if (n < 0) return 'negative';",
      "  if (n === 0) return 'zero';",
      "  return 'other';",
      "}",
    ].join("\n");

    const mutants = mutateTs(source, { file: "src/classify.ts", lines: new Set([3]) });

    expect(mutants.length).toBeGreaterThan(0);
    expect(mutants.every((m) => m.line === 3)).toBe(true);
    expect(mutants.some((m) => m.operator === "=== -> !==")).toBe(true);
  });

  it("skips lines marked with lie-detector-ignore", () => {
    const source = [
      "export function isPositive(n: number): boolean {",
      "  // lie-detector-ignore",
      "  return n > 0;",
      "}",
    ].join("\n");

    const mutants = mutateTs(source, { file: "src/math.ts", lines: new Set([2, 3]) });

    expect(mutants.every((m) => m.line !== 3)).toBe(true);
  });

  it("does not mutate import path literals", () => {
    const source = [
      "import { x } from './x';",
      "export const y = x ? 1 : 0;",
    ].join("\n");

    const mutants = mutateTs(source, { file: "src/x.ts" });

    expect(mutants.some((m) => m.line === 1 && m.operator.includes("->"))).toBe(false);
  });

  it("handles logical and arithmetic operators", () => {
    const source = [
      "export function calc(a: number, b: number): number {",
      "  if (a > 0 && b > 0) return a + b;",
      "  return a * b;",
      "}",
    ].join("\n");

    const mutants = mutateTs(source, { file: "src/calc.ts", lines: new Set([2, 3]) });
    const operators = mutants.map((m) => m.operator);

    expect(operators).toContain("&& -> ||");
    expect(operators).toContain("+ -> -");
    expect(operators).toContain("* -> /");
    expect(mutants.find((m) => m.operator === "&& -> ||")?.mutatedSource).toContain("a > 0 || b > 0");
  });
});
