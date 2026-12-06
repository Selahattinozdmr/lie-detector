import { parse } from "@babel/parser";
import traverseImport from "@babel/traverse";
import type { QuickFinding, QuickPattern } from "./types.js";

const traverseModule = traverseImport as any;
const traverse = (traverseModule.default ?? traverseModule) as (
  ast: any,
  visitors: any,
) => void;

const PARSER_PLUGINS: NonNullable<Parameters<typeof parse>[1]>["plugins"] = [
  "typescript",
  "jsx",
  "decorators-legacy",
  "classProperties",
  "topLevelAwait",
];

const MESSAGES: Record<QuickPattern, string> = {
  "no-assertion": "Test has no expect() or assert() call.",
  tautology: "Assertion compares a literal to itself.",
  "self-comparison": "Assertion compares a value to itself.",
  "snapshot-only": "Test only asserts a snapshot.",
  "mock-only": "Test only asserts that a mock was called.",
  "weak-assertion": "Test only asserts existence or truthiness.",
  "empty-test": "Test body is empty.",
};

const SEVERITY: Record<QuickPattern, QuickFinding["severity"]> = {
  "no-assertion": "high",
  tautology: "high",
  "self-comparison": "high",
  "snapshot-only": "medium",
  "mock-only": "medium",
  "weak-assertion": "medium",
  "empty-test": "high",
};

function testNameFromCall(node: any): string {
  const first = node.arguments?.[0];
  if (!first) return "(anonymous)";
  if (first.type === "StringLiteral") return first.value;
  if (first.type === "TemplateLiteral") {
    return first.quasis.map((quasi: any) => quasi.value.cooked ?? "").join("#{}");
  }
  return "(anonymous)";
}

function isTestCall(node: any): boolean {
  if (node.type !== "CallExpression") return false;
  const callee = node.callee;
  if (callee?.type === "Identifier") {
    return callee.name === "test" || callee.name === "it";
  }
  if (callee?.type === "MemberExpression" && callee.object?.type === "Identifier") {
    const base = callee.object.name;
    const member = callee.property?.name;
    return (
      (base === "test" || base === "it") &&
      ["only", "skip", "todo", "concurrent", "failing"].includes(member)
    );
  }
  return false;
}

function skipWhitespace(text: string, index: number): number {
  let i = index;
  while (i < text.length && /\s/.test(text[i])) i += 1;
  return i;
}

function extractMatchers(text: string): string[] {
  const matchers: string[] = [];
  let searchFrom = 0;

  for (;;) {
    const expectIndex = text.indexOf("expect", searchFrom);
    if (expectIndex === -1) break;

    let cursor = skipWhitespace(text, expectIndex + "expect".length);
    if (text[cursor] !== "(") {
      searchFrom = expectIndex + "expect".length;
      continue;
    }

    let depth = 0;
    let end = cursor;
    for (; end < text.length; end += 1) {
      if (text[end] === "(") depth += 1;
      else if (text[end] === ")") {
        depth -= 1;
        if (depth === 0) {
          end += 1;
          break;
        }
      }
    }

    let matcherStart = skipWhitespace(text, end);
    if (text.startsWith(".not", matcherStart)) {
      matcherStart = skipWhitespace(text, matcherStart + ".not".length);
    }
    if (text[matcherStart] === ".") {
      matcherStart = skipWhitespace(text, matcherStart + 1);
      const match = /^[A-Za-z_$][\w$]*/.exec(text.slice(matcherStart));
      if (match) {
        const name = match[0];
        const afterName = skipWhitespace(text, matcherStart + name.length);
        if (text[afterName] === "(") matchers.push(name);
      }
    }

    searchFrom = end;
  }

  return matchers;
}

function analyzeBlock(blockText: string): QuickPattern | null {
  const assertionCount = (blockText.match(/\b(?:expect|assert)\s*\(/g) ?? []).length;
  if (assertionCount === 0) return "no-assertion";

  const matchers = extractMatchers(blockText);

  if (
    /expect\s*\(\s*(true|false|-?\d+|["'][^"']*["'])\s*\)\s*\.\s*(?:toBe|toEqual|toStrictEqual)\s*\(\s*\1\s*\)/.test(
      blockText,
    )
  ) {
    return "tautology";
  }

  if (
    /expect\s*\(\s*([A-Za-z_$][\w$]*)\s*\)\s*\.\s*(?:toBe|toEqual|toStrictEqual)\s*\(\s*\1\s*\)/.test(
      blockText,
    )
  ) {
    return "self-comparison";
  }

  if (
    matchers.length > 0 &&
    matchers.every((name) => name === "toMatchSnapshot" || name === "toMatchInlineSnapshot")
  ) {
    return "snapshot-only";
  }

  if (matchers.length > 0 && matchers.every((name) => name.startsWith("toHaveBeenCalled"))) {
    return "mock-only";
  }

  if (
    matchers.length > 0 &&
    matchers.every((name) =>
      ["toBeDefined", "toBeTruthy", "toBeFalsy", "toBeNull"].includes(name),
    )
  ) {
    return "weak-assertion";
  }

  return null;
}

export function quickScanTs(source: string, file = "input.test.ts"): QuickFinding[] {
  const ast = parse(source, {
    sourceType: "unambiguous",
    errorRecovery: true,
    plugins: PARSER_PLUGINS,
  });

  const findings: QuickFinding[] = [];

  traverse(ast, {
    CallExpression(path: any) {
      if (!isTestCall(path.node)) return;
      const callback = path.node.arguments?.[1];
      if (!callback || (callback.type !== "FunctionExpression" && callback.type !== "ArrowFunctionExpression")) {
        return;
      }

      const blockText = source.slice(callback.start ?? 0, callback.end ?? 0);
      const pattern = analyzeBlock(blockText);
      if (!pattern) return;

      findings.push({
        file,
        line: path.node.loc?.start.line ?? 1,
        testName: testNameFromCall(path.node),
        pattern,
        message: MESSAGES[pattern],
        severity: SEVERITY[pattern],
      });
    },
  });

  return findings;
}
