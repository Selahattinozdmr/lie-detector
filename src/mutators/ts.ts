import { parse, parseExpression } from "@babel/parser";
import generateImport from "@babel/generator";
import traverseImport from "@babel/traverse";
import * as t from "@babel/types";
import type { Mutant } from "./types.js";

// Babel ships CJS packages. Depending on the loader, the callable is either
// the default import or a `default` property on the namespace. Resolve both.
const generateModule = generateImport as any;
const generate = (generateModule.default ?? generateModule) as (
  ast: any,
  options?: any,
  code?: string,
) => { code: string };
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
  "classPrivateProperties",
  "classPrivateMethods",
  "dynamicImport",
  "importMeta",
  "topLevelAwait",
];

const OPERATOR_MAP: Record<string, string> = {
  "<": "<=",
  ">": ">=",
  "<=": "<",
  ">=": ">",
  "===": "!==",
  "!==": "===",
  "==": "!=",
  "!=": "==",
  "+": "-",
  "-": "+",
  "*": "/",
  "/": "*",
  "%": "*",
  "&&": "||",
  "||": "&&",
};

type MutationKind = "operator" | "return" | "negate" | "string" | "boolean" | "number";

interface Candidate {
  kind: MutationKind;
  nodeType: string;
  start: number;
  end: number;
  line: number;
  column: number;
  operator: string;
  original: string;
  replacement: string;
  testSource?: string;
}

export interface MutateTsOptions {
  file?: string;
  lines?: Set<number>;
}

function isIgnored(source: string, line: number): boolean {
  const lines = source.split(/\r?\n/);
  return (
    (lines[line - 1] ?? "").includes("lie-detector-ignore") ||
    (lines[line - 2] ?? "").includes("lie-detector-ignore")
  );
}

function lineOf(node: { loc?: { start: { line: number; column: number } } | null }): number {
  return node.loc?.start.line ?? 0;
}

function columnOf(node: { loc?: { start: { line: number; column: number } } | null }): number {
  return (node.loc?.start.column ?? 0) + 1;
}

function applyMutation(node: any, candidate: Candidate): void {
  switch (candidate.kind) {
    case "operator":
      node.operator = candidate.replacement;
      break;
    case "return":
      node.argument = t.identifier("undefined");
      break;
    case "negate":
      node.test = parseExpression(`!(${candidate.testSource ?? ""})`, {
        plugins: PARSER_PLUGINS,
      });
      break;
    case "string":
      node.value = candidate.replacement;
      node.extra = undefined;
      break;
    case "boolean":
      node.value = candidate.replacement === "true";
      node.extra = undefined;
      break;
    case "number":
      node.value = Number(candidate.replacement);
      node.extra = undefined;
      break;
  }
}

function findNode(
  root: any,
  start: number,
  end: number,
  type: string,
): any | null {
  let found: any | null = null;

  const visit = (node: any): void => {
    if (found || !node || typeof node !== "object") return;
    if (node.start === start && node.end === end && node.type === type) {
      found = node;
      return;
    }
    const keys = t.VISITOR_KEYS[node.type] ?? [];
    for (const key of keys) {
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) visit(item);
      } else {
        visit(child);
      }
      if (found) return;
    }
  };

  visit(root);
  return found;
}

function isImportLike(parent: any): boolean {
  if (!parent) return false;
  return (
    parent.type === "ImportDeclaration" ||
    parent.type === "ExportAllDeclaration" ||
    parent.type === "ExportNamedDeclaration" ||
    parent.type === "TSImportType" ||
    parent.type === "TSExternalModuleReference" ||
    parent.type === "TSLiteralType" ||
    parent.type === "JSXAttribute"
  );
}

export function mutateTs(source: string, options: MutateTsOptions = {}): Mutant[] {
  const file = options.file ?? "input.ts";
  const allowedLines = options.lines;
  const ast = parse(source, {
    sourceType: "unambiguous",
    errorRecovery: true,
    plugins: PARSER_PLUGINS,
  });

  const candidates: Candidate[] = [];

  const add = (candidate: Candidate): void => {
    if (candidate.line <= 0) return;
    if (allowedLines && !allowedLines.has(candidate.line)) return;
    if (isIgnored(source, candidate.line)) return;
    if (candidate.original === candidate.replacement) return;
    candidates.push(candidate);
  };

  const addOperator = (node: any): void => {
    const replacement = OPERATOR_MAP[node.operator];
    if (!replacement) return;
    add({
      kind: "operator",
      nodeType: node.type,
      start: node.start,
      end: node.end,
      line: lineOf(node),
      column: columnOf(node),
      operator: `${node.operator} -> ${replacement}`,
      original: node.operator,
      replacement,
    });
  };

  traverse(ast, {
    BinaryExpression(path: any) {
      addOperator(path.node);
    },
    LogicalExpression(path: any) {
      addOperator(path.node);
    },
    ReturnStatement(path: any) {
      const argument = path.node.argument;
      if (!argument) return;
      if (argument.type === "Identifier" && argument.name === "undefined") return;
      add({
        kind: "return",
        nodeType: path.node.type,
        start: path.node.start ?? 0,
        end: path.node.end ?? 0,
        line: lineOf(path.node),
        column: columnOf(path.node),
        operator: "return -> undefined",
        original: source.slice(argument.start ?? 0, argument.end ?? 0),
        replacement: "undefined",
      });
    },
    IfStatement(path: any) {
      const test = path.node.test;
      add({
        kind: "negate",
        nodeType: path.node.type,
        start: path.node.start ?? 0,
        end: path.node.end ?? 0,
        line: lineOf(test),
        column: columnOf(test),
        operator: "condition -> negated",
        original: source.slice(test.start ?? 0, test.end ?? 0),
        replacement: `!(${source.slice(test.start ?? 0, test.end ?? 0)})`,
        testSource: source.slice(test.start ?? 0, test.end ?? 0),
      });
    },
    ConditionalExpression(path: any) {
      const test = path.node.test;
      add({
        kind: "negate",
        nodeType: path.node.type,
        start: path.node.start ?? 0,
        end: path.node.end ?? 0,
        line: lineOf(test),
        column: columnOf(test),
        operator: "condition -> negated",
        original: source.slice(test.start ?? 0, test.end ?? 0),
        replacement: `!(${source.slice(test.start ?? 0, test.end ?? 0)})`,
        testSource: source.slice(test.start ?? 0, test.end ?? 0),
      });
    },
    StringLiteral(path: any) {
      if (isImportLike(path.parent)) return;
      const value = path.node.value;
      const replacement = value === "" ? "lie-detector" : "";
      add({
        kind: "string",
        nodeType: path.node.type,
        start: path.node.start ?? 0,
        end: path.node.end ?? 0,
        line: lineOf(path.node),
        column: columnOf(path.node),
        operator: `string "${value}" -> "${replacement}"`,
        original: value,
        replacement,
      });
    },
    BooleanLiteral(path: any) {
      const value = path.node.value;
      const replacement = !value;
      add({
        kind: "boolean",
        nodeType: path.node.type,
        start: path.node.start ?? 0,
        end: path.node.end ?? 0,
        line: lineOf(path.node),
        column: columnOf(path.node),
        operator: `${value} -> ${replacement}`,
        original: String(value),
        replacement: String(replacement),
      });
    },
    NumericLiteral(path: any) {
      const value = path.node.value;
      const replacement = value === 0 ? 1 : 0;
      add({
        kind: "number",
        nodeType: path.node.type,
        start: path.node.start ?? 0,
        end: path.node.end ?? 0,
        line: lineOf(path.node),
        column: columnOf(path.node),
        operator: `${value} -> ${replacement}`,
        original: String(value),
        replacement: String(replacement),
      });
    },
  });

  const mutants: Mutant[] = [];
  const seen = new Set<string>();

  for (const candidate of candidates) {
    const key = `${candidate.start}:${candidate.end}:${candidate.operator}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const clone = JSON.parse(JSON.stringify(ast));
    const target = findNode(clone, candidate.start, candidate.end, candidate.nodeType);
    if (!target) continue;

    applyMutation(target, candidate);

    let mutatedSource: string;
    try {
      mutatedSource = generate(
        clone,
        { retainLines: true, comments: true, compact: false },
        source,
      ).code;
    } catch {
      continue;
    }

    if (mutatedSource === source) continue;

    mutants.push({
      id: `${file}:${candidate.line}:${candidate.column}:${mutants.length + 1}`,
      file,
      line: candidate.line,
      column: candidate.column,
      operator: candidate.operator,
      original: candidate.original,
      replacement: candidate.replacement,
      mutatedSource,
      start: candidate.start,
      end: candidate.end,
    });
  }

  return mutants;
}
