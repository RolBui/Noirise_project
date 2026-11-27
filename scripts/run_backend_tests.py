from __future__ import annotations

import sys
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = ROOT / "back-end_Noirise"
sys.path.insert(0, str(BACKEND_ROOT))


if __name__ == "__main__":
    suite = unittest.defaultTestLoader.discover(
        str(BACKEND_ROOT / "tests"), pattern="test_*.py"
    )
    result = unittest.TextTestRunner(verbosity=1).run(suite)
    raise SystemExit(not result.wasSuccessful())
