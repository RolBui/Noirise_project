from __future__ import annotations

import runpy
import sys
import os
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = ROOT / "back-end_Noirise"
sys.path.insert(0, str(BACKEND_ROOT))
os.chdir(BACKEND_ROOT)
runpy.run_path(str(BACKEND_ROOT / "seed.py"), run_name="__main__")
