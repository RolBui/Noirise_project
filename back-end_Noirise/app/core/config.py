import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv


BACKEND_ROOT = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_ROOT.parent

load_dotenv(PROJECT_ROOT / ".env")
load_dotenv(BACKEND_ROOT / ".env", override=True)

DEFAULT_DATABASE_URL = "sqlite:///./noirise.db"


def _split_csv(value: str) -> list[str]:
    return [item.strip() for item in value.split(",") if item.strip()]


DEFAULT_CORS_ORIGINS = ""


@dataclass(frozen=True)
class Settings:
    app_name: str = os.getenv("APP_NAME", "Noirise API")
    api_prefix: str = os.getenv("API_PREFIX", "/api/v1")
    database_url: str = os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL)
    root_admin_email: str = os.getenv(
        "SEED_ROOT_ADMIN_EMAIL", "admin@noirise.local"
    )
    cors_origins: list[str] = None  # type: ignore[assignment]
    demo_seed_on_startup: bool = (
        os.getenv("DEMO_SEED_ON_STARTUP", "false").lower() == "true"
    )
    auto_create_tables: bool = (
        os.getenv("AUTO_CREATE_TABLES", "true").lower() == "true"
    )

    def __post_init__(self) -> None:
        origins = os.getenv("CORS_ORIGINS", DEFAULT_CORS_ORIGINS)
        object.__setattr__(self, "cors_origins", _split_csv(origins))


settings = Settings()
