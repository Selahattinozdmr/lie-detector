import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { quickScanTs } from "../src/quick/ts.js";
import { quickScanPy } from "../src/quick/py.js";

const TS_FIXTURE = `
it("no assertion", () => {
  add(1, 2);
});

it("tautology", () => {
  expect(true).toBe(true);
});

it("self comparison", () => {
  const x = 1;
  expect(x).toBe(x);
});

it("snapshot only", () => {
  expect(value).toMatchSnapshot();
});

it("mock only", () => {
  expect(fn).toHaveBeenCalled();
});

it("weak assertion", () => {
  expect(value).toBeDefined();
});

it("good adds", () => {
  expect(add(2, 3)).toBe(5);
});

it("good throws", () => {
  expect(() => fail()).toThrow();
});

it("good multiple", () => {
  expect(x).toBe(1);
  expect(y).toBe(2);
});
`;

const PY_FIXTURE = `
def test_no_assertion():
    add(1, 2)

def test_tautology():
    assert True

def test_self_comparison():
    x = 1
    assert x == x

def test_mock_only(mocker):
    mocker.assert_called_once()

def test_empty():
    pass

def test_weak():
    result = add(1, 2)
    assert result is not None

def test_good_add():
    assert add(2, 3) == 5

def test_good_raises():
    with pytest.raises(ValueError):
        fail()

def test_good_multiple():
    assert x == 1
    assert y == 2
`;

describe("quickScanTs", () => {
  it("catches six bad patterns and leaves good tests alone", () => {
    const findings = quickScanTs(TS_FIXTURE, "test/quick.test.ts");
    const patterns = new Set(findings.map((finding) => finding.pattern));
    const names = findings.map((finding) => finding.testName);

    expect(patterns).toEqual(
      new Set(["no-assertion", "tautology", "self-comparison", "snapshot-only", "mock-only", "weak-assertion"]),
    );
    expect(names).not.toContain("good adds");
    expect(names).not.toContain("good throws");
    expect(names).not.toContain("good multiple");
  });
});

describe("quickScanPy", () => {
  it("catches six bad patterns and leaves good tests alone", () => {
    const dir = mkdtempSync(join(tmpdir(), "lie-detector-quick-py-"));
    try {
      const file = join(dir, "test_quick.py");
      writeFileSync(file, PY_FIXTURE);

      const findings = quickScanPy(file);
      const patterns = new Set(findings.map((finding) => finding.pattern));
      const names = findings.map((finding) => finding.testName);

      expect(patterns).toEqual(
        new Set(["no-assertion", "tautology", "self-comparison", "mock-only", "empty-test", "weak-assertion"]),
      );
      expect(names).not.toContain("test_good_add");
      expect(names).not.toContain("test_good_raises");
      expect(names).not.toContain("test_good_multiple");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
