import unittest

from scripts.py.mutate import mutate_source


class MutateSourceTests(unittest.TestCase):
    def test_expected_operators_on_changed_line(self):
        source = "def is_positive(n):\n    return n > 0\n"

        mutants = mutate_source(source, filename="calc.py", lines={2})

        operators = sorted(m["operator"] for m in mutants)
        self.assertEqual(operators, ["0 -> 1", "> -> >=", "return -> None"])
        self.assertTrue(all(m["line"] == 2 for m in mutants))
        self.assertTrue(any("n >= 0" in m["mutatedSource"] for m in mutants))
        self.assertTrue(any("return None" in m["mutatedSource"] for m in mutants))

    def test_logical_and_arithmetic(self):
        source = (
            "def calc(a, b):\n"
            "    if a > 0 and b > 0:\n"
            "        return a + b\n"
            "    return a * b\n"
        )

        mutants = mutate_source(source, filename="calc.py", lines={2, 3})
        operators = [m["operator"] for m in mutants]

        self.assertIn("and -> or", operators)
        self.assertIn("+ -> -", operators)
        self.assertTrue(all(m["line"] in {2, 3} for m in mutants))

    def test_literals_and_negation(self):
        source = (
            "def label(flag):\n"
            "    if flag:\n"
            "        return 'yes' if True else 'no'\n"
        )

        mutants = mutate_source(source, filename="label.py")
        operators = [m["operator"] for m in mutants]

        self.assertTrue(any(op.startswith("string ") for op in operators))
        self.assertIn("True -> False", operators)
        self.assertIn("condition -> negated", operators)

    def test_ignore_marker(self):
        source = "def f(n):\n    # lie-detector-ignore\n    return n > 0\n"

        mutants = mutate_source(source, filename="f.py", lines={3})

        self.assertTrue(all(m["line"] != 3 for m in mutants))

    def test_does_not_mutate_import_paths(self):
        source = "import os\nfrom x import y\n\ndef f():\n    return 1\n"

        mutants = mutate_source(source, filename="f.py", lines={1, 2})

        self.assertEqual(mutants, [])


if __name__ == "__main__":
    unittest.main()
