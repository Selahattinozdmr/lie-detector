#!/usr/bin/env python3
"""Static, zero-execution test quality checks for Python test files."""

from __future__ import annotations

import argparse
import ast
import json
import sys
from typing import Dict, List, Optional


MESSAGES = {
    "no-assertion": "Test has no assert statement or assertion helper call.",
    "tautology": "Assertion compares a literal to itself or asserts a constant truth.",
    "self-comparison": "Assertion compares a value to itself.",
    "snapshot-only": "Test only asserts a snapshot.",
    "mock-only": "Test only asserts that a mock was called.",
    "weak-assertion": "Test only asserts existence or truthiness.",
    "empty-test": "Test body is empty.",
}

SEVERITY = {
    "no-assertion": "high",
    "tautology": "high",
    "self-comparison": "high",
    "snapshot-only": "medium",
    "mock-only": "medium",
    "weak-assertion": "medium",
    "empty-test": "high",
}

MOCK_METHODS = {
    "assert_called",
    "assert_called_once",
    "assert_called_with",
    "assert_called_once_with",
    "assert_any_call",
    "assert_has_calls",
    "assert_not_called",
}


def _call_attr(node: ast.AST) -> Optional[str]:
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
        return node.func.attr
    return None


def _is_none(node: ast.AST) -> bool:
    return isinstance(node, ast.Constant) and node.value is None


def _is_constant_truth(node: ast.AST) -> bool:
    if isinstance(node, ast.Constant) and isinstance(node.value, bool):
        return node.value is True
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return node.value == 1
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.Not):
        return _is_constant_truth(node.operand)
    return False


def _is_weak_assert(node: ast.AST) -> bool:
    if not isinstance(node, ast.Assert):
        return False
    test = node.test
    if not isinstance(test, ast.Compare) or len(test.ops) != 1 or len(test.comparators) != 1:
        return False
    if not isinstance(test.ops[0], (ast.Is, ast.IsNot)):
        return False
    return _is_none(test.comparators[0])


def _is_self_compare(node: ast.AST) -> bool:
    if not isinstance(node, ast.Assert):
        return False
    test = node.test
    if not isinstance(test, ast.Compare) or len(test.ops) != 1 or len(test.comparators) != 1:
        return False
    left = ast.unparse(test.left)
    right = ast.unparse(test.comparators[0])
    return left == right


def _has_raises(body: List[ast.stmt]) -> bool:
    for node in ast.walk(ast.Module(body=body, type_ignores=[])):
        if isinstance(node, ast.With):
            for item in node.items:
                call = item.context_expr
                if isinstance(call, ast.Call):
                    func = call.func
                    if isinstance(func, ast.Attribute) and func.attr == "raises":
                        return True
                    if isinstance(func, ast.Name) and func.id == "raises":
                        return True
    return False


def analyze_test(node: ast.FunctionDef) -> Optional[str]:
    body = node.body
    if len(body) == 1 and isinstance(body[0], ast.Pass):
        return "empty-test"

    asserts: List[ast.Assert] = []
    value_helpers = 0
    mock_calls = 0

    for child in ast.walk(ast.Module(body=body, type_ignores=[])):
        if isinstance(child, ast.Assert):
            asserts.append(child)
        elif isinstance(child, ast.Call):
            attr = _call_attr(child)
            if attr in MOCK_METHODS:
                mock_calls += 1
            elif attr and attr.startswith("assert"):
                value_helpers += 1

    has_raises = _has_raises(body)
    has_value_assertion = bool(asserts) or value_helpers > 0 or has_raises

    if not has_value_assertion and mock_calls == 0:
        return "no-assertion"

    if any(_is_constant_truth(assert_node.test) for assert_node in asserts):
        return "tautology"

    if any(_is_self_compare(assert_node) for assert_node in asserts):
        return "self-comparison"

    if mock_calls > 0 and not has_value_assertion:
        return "mock-only"

    if asserts and not has_raises and value_helpers == 0 and all(
        _is_weak_assert(assert_node) for assert_node in asserts
    ):
        return "weak-assertion"

    return None


def quick_scan(source: str, filename: str = "test_input.py") -> List[Dict[str, object]]:
    tree = ast.parse(source, filename=filename)
    findings: List[Dict[str, object]] = []

    for node in tree.body:
        if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            continue
        if not node.name.startswith("test_"):
            continue

        pattern = analyze_test(node)
        if pattern is None:
            continue

        findings.append(
            {
                "file": filename,
                "line": node.lineno,
                "testName": node.name,
                "pattern": pattern,
                "message": MESSAGES[pattern],
                "severity": SEVERITY[pattern],
            }
        )

    return findings


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Static test quality checks for Python")
    parser.add_argument("--file", required=True, help="Python test file")
    args = parser.parse_args(argv)

    with open(args.file, "r", encoding="utf-8") as handle:
        source = handle.read()

    json.dump(quick_scan(source, args.file), sys.stdout, ensure_ascii=False)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
