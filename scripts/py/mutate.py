#!/usr/bin/env python3
"""Small, stdlib-only Python mutator for lie-detector.

Usage:
  python3 mutate.py --file path/to/file.py [--lines 1,2,3] [--max 50]

Prints a JSON array. Each item has the same shape as the TypeScript mutator's
Mutant: id, file, line, column, operator, original, replacement, mutatedSource.
"""

from __future__ import annotations

import argparse
import ast
import copy
import json
import sys
from typing import Dict, Iterable, List, Optional, Set, Tuple


COMPARE_MAP = {
    ast.Lt: (ast.LtE, "< -> <="),
    ast.LtE: (ast.Lt, "<= -> <"),
    ast.Gt: (ast.GtE, "> -> >="),
    ast.GtE: (ast.Gt, ">= -> >"),
    ast.Eq: (ast.NotEq, "== -> !="),
    ast.NotEq: (ast.Eq, "!= -> =="),
    ast.Is: (ast.IsNot, "is -> is not"),
    ast.IsNot: (ast.Is, "is not -> is"),
    ast.In: (ast.NotIn, "in -> not in"),
    ast.NotIn: (ast.In, "not in -> in"),
}

BINOP_MAP = {
    ast.Add: (ast.Sub, "+ -> -"),
    ast.Sub: (ast.Add, "- -> +"),
    ast.Mult: (ast.Div, "* -> /"),
    ast.Div: (ast.Mult, "/ -> *"),
    ast.FloorDiv: (ast.Div, "// -> /"),
    ast.Mod: (ast.Mult, "% -> *"),
}

BOOLOP_MAP = {
    ast.And: (ast.Or, "and -> or"),
    ast.Or: (ast.And, "or -> and"),
}


def _line(node: ast.AST) -> int:
    return getattr(node, "lineno", 0) or 0


def _column(node: ast.AST) -> int:
    return (getattr(node, "col_offset", 0) or 0) + 1


def _is_ignored(source: str, line: int) -> bool:
    rows = source.splitlines()
    current = rows[line - 1] if 0 <= line - 1 < len(rows) else ""
    previous = rows[line - 2] if 0 <= line - 2 < len(rows) else ""
    return "lie-detector-ignore" in current or "lie-detector-ignore" in previous


def _parents(tree: ast.AST) -> Dict[ast.AST, ast.AST]:
    parent: Dict[ast.AST, ast.AST] = {}
    for node in ast.walk(tree):
        for child in ast.iter_child_nodes(node):
            parent[child] = node
    return parent


def _find_clone(root: ast.AST, candidate: dict) -> Optional[ast.AST]:
    for node in ast.walk(root):
        if (
            type(node).__name__ == candidate["nodeType"]
            and getattr(node, "lineno", 0) == candidate["line"]
            and (getattr(node, "col_offset", 0) or 0) + 1 == candidate["column"]
            and getattr(node, "end_lineno", None) == candidate["endLine"]
            and getattr(node, "end_col_offset", None) == candidate["endColumn"]
        ):
            return node
    return None


def _apply(node: ast.AST, candidate: dict) -> None:
    kind = candidate["kind"]
    if kind == "compare":
        new_cls = COMPARE_MAP[type(node.ops[candidate["opIndex"]])][0]
        node.ops[candidate["opIndex"]] = new_cls()
    elif kind == "binop":
        new_cls = BINOP_MAP[type(node.op)][0]
        node.op = new_cls()
    elif kind == "boolop":
        new_cls = BOOLOP_MAP[type(node.op)][0]
        node.op = new_cls()
    elif kind == "return":
        node.value = ast.Constant(value=None)
    elif kind == "negate":
        node.test = ast.UnaryOp(op=ast.Not(), operand=node.test)
    elif kind == "string":
        node.value = candidate["replacement"]
        node.kind = None
    elif kind == "boolean":
        node.value = candidate["replacement"] == "True"
        node.kind = None
    elif kind == "number":
        node.value = 1 if node.value == 0 else 0
        node.kind = None


def _add(
    candidates: List[dict],
    *,
    kind: str,
    node: ast.AST,
    source: str,
    lines: Optional[Set[int]],
    operator: str,
    original: str,
    replacement: str,
    node_type: Optional[str] = None,
    op_index: int = 0,
) -> None:
    line = _line(node)
    if line <= 0:
        return
    if lines is not None and line not in lines:
        return
    if _is_ignored(source, line):
        return
    candidates.append(
        {
            "kind": kind,
            "nodeType": node_type or type(node).__name__,
            "line": line,
            "column": _column(node),
            "endLine": getattr(node, "end_lineno", None),
            "endColumn": getattr(node, "end_col_offset", None),
            "operator": operator,
            "original": original,
            "replacement": replacement,
            "opIndex": op_index,
        }
    )


def mutate_source(
    source: str,
    filename: str = "input.py",
    lines: Optional[Iterable[int]] = None,
) -> List[dict]:
    tree = ast.parse(source, filename=filename)
    parent = _parents(tree)
    allowed: Optional[Set[int]] = set(lines) if lines is not None else None
    candidates: List[dict] = []

    for node in ast.walk(tree):
        node_type = type(node).__name__

        if isinstance(node, ast.Compare):
            for index, op in enumerate(node.ops):
                mapped = COMPARE_MAP.get(type(op))
                if mapped:
                    _add(
                        candidates,
                        kind="compare",
                        node=node,
                        source=source,
                        lines=allowed,
                        operator=mapped[1],
                        original=type(op).__name__,
                        replacement=mapped[0].__name__,
                        op_index=index,
                    )

        elif isinstance(node, ast.BinOp):
            mapped = BINOP_MAP.get(type(node.op))
            if mapped:
                _add(
                    candidates,
                    kind="binop",
                    node=node,
                    source=source,
                    lines=allowed,
                    operator=mapped[1],
                    original=type(node.op).__name__,
                    replacement=mapped[0].__name__,
                )

        elif isinstance(node, ast.BoolOp):
            mapped = BOOLOP_MAP.get(type(node.op))
            if mapped:
                _add(
                    candidates,
                    kind="boolop",
                    node=node,
                    source=source,
                    lines=allowed,
                    operator=mapped[1],
                    original=type(node.op).__name__,
                    replacement=mapped[0].__name__,
                )

        elif isinstance(node, ast.Return) and node.value is not None:
            if isinstance(node.value, ast.Constant) and node.value.value is None:
                continue
            _add(
                candidates,
                kind="return",
                node=node,
                source=source,
                lines=allowed,
                operator="return -> None",
                original=ast.unparse(node.value),
                replacement="None",
            )

        elif isinstance(node, (ast.If, ast.IfExp)):
            _add(
                candidates,
                kind="negate",
                node=node,
                source=source,
                lines=allowed,
                operator="condition -> negated",
                original=ast.unparse(node.test),
                replacement="not (...)",
            )

        elif isinstance(node, ast.Constant):
            p = parent.get(node)
            if isinstance(p, (ast.Import, ast.ImportFrom, ast.JoinedStr, ast.Expr)):
                continue
            if isinstance(node.value, bool):
                _add(
                    candidates,
                    kind="boolean",
                    node=node,
                    source=source,
                    lines=allowed,
                    operator=f"{node.value} -> {not node.value}",
                    original=str(node.value),
                    replacement=str(not node.value),
                )
            elif isinstance(node.value, str):
                replacement = "" if node.value else "lie-detector"
                _add(
                    candidates,
                    kind="string",
                    node=node,
                    source=source,
                    lines=allowed,
                    operator=f'string "{node.value}" -> "{replacement}"',
                    original=node.value,
                    replacement=replacement,
                )
            elif isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
                replacement = 1 if node.value == 0 else 0
                _add(
                    candidates,
                    kind="number",
                    node=node,
                    source=source,
                    lines=allowed,
                    operator=f"{node.value} -> {replacement}",
                    original=str(node.value),
                    replacement=str(replacement),
                )

    mutants: List[dict] = []
    seen = set()
    for candidate in candidates:
        key = (
            candidate["nodeType"],
            candidate["line"],
            candidate["column"],
            candidate["endLine"],
            candidate["endColumn"],
            candidate["operator"],
            candidate["opIndex"],
        )
        if key in seen:
            continue
        seen.add(key)

        clone = copy.deepcopy(tree)
        target = _find_clone(clone, candidate)
        if target is None:
            continue
        try:
            _apply(target, candidate)
            ast.fix_missing_locations(clone)
            mutated_source = ast.unparse(clone).rstrip() + "\n"
        except Exception:
            continue

        if mutated_source == source:
            continue

        mutants.append(
            {
                "id": f"{filename}:{candidate['line']}:{candidate['column']}:{len(mutants) + 1}",
                "file": filename,
                "line": candidate["line"],
                "column": candidate["column"],
                "operator": candidate["operator"],
                "original": candidate["original"],
                "replacement": candidate["replacement"],
                "mutatedSource": mutated_source,
            }
        )

    return mutants


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Generate Python mutants as JSON")
    parser.add_argument("--file", required=True, help="Python source file")
    parser.add_argument("--lines", default="", help="Comma-separated changed line numbers")
    parser.add_argument("--max", type=int, default=0, help="Maximum mutants (0 = no limit)")
    args = parser.parse_args(argv)

    lines: Optional[Set[int]]
    if args.lines.strip():
        try:
            lines = {int(part) for part in args.lines.split(",") if part.strip()}
        except ValueError:
            parser.error("--lines must be a comma-separated list of integers")
    else:
        lines = None

    with open(args.file, "r", encoding="utf-8") as handle:
        source = handle.read()

    mutants = mutate_source(source, filename=args.file, lines=lines)
    if args.max and args.max > 0:
        mutants = mutants[: args.max]
    json.dump(mutants, sys.stdout, ensure_ascii=False)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
