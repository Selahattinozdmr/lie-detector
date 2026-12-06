import unittest

from scripts.py.quick import quick_scan


class QuickScanTests(unittest.TestCase):
    def test_catches_tautology_and_no_assertion(self):
        source = (
            "def test_tautology():\n"
            "    assert True\n"
            "\n"
            "def test_no_assertion():\n"
            "    add(1, 2)\n"
        )

        findings = quick_scan(source, filename="test_quick.py")
        patterns = {finding["pattern"] for finding in findings}

        self.assertEqual(patterns, {"tautology", "no-assertion"})

    def test_good_tests_are_not_flagged(self):
        source = (
            "def test_add():\n"
            "    assert add(2, 3) == 5\n"
            "\n"
            "def test_raises():\n"
            "    with pytest.raises(ValueError):\n"
            "        fail()\n"
            "\n"
            "def test_multiple():\n"
            "    assert x == 1\n"
            "    assert y == 2\n"
        )

        self.assertEqual(quick_scan(source, filename="test_good.py"), [])


if __name__ == "__main__":
    unittest.main()
