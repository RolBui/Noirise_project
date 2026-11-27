from __future__ import annotations

import os
from pathlib import Path

import uvicorn
from dotenv import load_dotenv


ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = ROOT / "back-end_Noirise"
load_dotenv(ROOT / ".env")
load_dotenv(BACKEND_ROOT / ".env", override=True)
os.chdir(BACKEND_ROOT)


if __name__ == "__main__":
    port_value = os.getenv("API_PORT")
    if not port_value:
        raise RuntimeError("API_PORT must be configured in back-end_Noirise/.env")
    uvicorn.run(
        "app.main:app",
        app_dir=str(BACKEND_ROOT),
        host=os.getenv("API_HOST", "0.0.0.0"),
        port=int(port_value),
        reload=os.getenv("API_RELOAD", "true").lower() == "true",
    )
