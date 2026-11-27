from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv


ASSISTANT_ROOT = Path(__file__).resolve().parent
BACKEND_ROOT = ASSISTANT_ROOT.parents[1]
PROJECT_ROOT = BACKEND_ROOT.parent
SKILLS_ROOT = ASSISTANT_ROOT / "skills"

load_dotenv(PROJECT_ROOT / ".env")
load_dotenv(BACKEND_ROOT / ".env", override=True)


def _int_env(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except ValueError:
        return default


def _float_env(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, str(default)))
    except ValueError:
        return default


@dataclass(frozen=True)
class Settings:
    service_name: str = os.getenv("ASSISTANT_NAME", "Noirise Operations Assistant")
    backend_api_url: str = os.getenv("ASSISTANT_BACKEND_URL", "").rstrip("/")
    provider: str = os.getenv("ASSISTANT_PROVIDER", "mock").strip().lower()
    model: str = os.getenv("ASSISTANT_MODEL", "gpt-5-mini")
    provider_api_key: str = os.getenv("ASSISTANT_PROVIDER_API_KEY", "")
    provider_base_url: str = os.getenv(
        "ASSISTANT_PROVIDER_BASE_URL", "https://api.openai.com/v1"
    ).rstrip("/")
    allow_mock_fallback: bool = (
        os.getenv("ASSISTANT_ALLOW_MOCK_FALLBACK", "true").lower() == "true"
    )
    request_timeout_seconds: float = _float_env(
        "ASSISTANT_REQUEST_TIMEOUT_SECONDS", 20
    )
    max_context_chars: int = _int_env("ASSISTANT_MAX_CONTEXT_CHARS", 24_000)
    max_history_messages: int = _int_env("ASSISTANT_MAX_HISTORY_MESSAGES", 12)


settings = Settings()

