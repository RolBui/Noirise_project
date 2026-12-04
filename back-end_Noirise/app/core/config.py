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
    sepay_webhook_api_key: str = os.getenv("SEPAY_WEBHOOK_API_KEY", "")
    sepay_bank_account_number: str = os.getenv("SEPAY_BANK_ACCOUNT_NUMBER", "")
    sepay_bank_code: str = os.getenv("SEPAY_BANK_CODE", "Sacombank")
    sepay_payment_code_prefix: str = os.getenv(
        "SEPAY_PAYMENT_CODE_PREFIX", "NOIRISE"
    )
    sepay_payment_expiry_minutes: int = int(
        os.getenv("SEPAY_PAYMENT_EXPIRY_MINUTES", "15")
    )
    # Keep these server-side only.  The frontend never needs an API key or
    # secret: it receives the resulting secure delivery URL from the API.
    cloudinary_cloud_name: str = os.getenv("CLOUDINARY_CLOUD_NAME", "").strip()
    cloudinary_api_key: str = os.getenv("CLOUDINARY_API_KEY", "").strip()
    cloudinary_api_secret: str = os.getenv("CLOUDINARY_API_SECRET", "").strip()
    cloudinary_menu_folder: str = os.getenv(
        "CLOUDINARY_MENU_FOLDER", "noirise/menu-items"
    ).strip("/")

    def __post_init__(self) -> None:
        origins = os.getenv("CORS_ORIGINS", DEFAULT_CORS_ORIGINS)
        object.__setattr__(self, "cors_origins", _split_csv(origins))


settings = Settings()
