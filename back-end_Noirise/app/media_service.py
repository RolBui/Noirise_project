"""Media storage helpers shared by authenticated upload endpoints."""

from __future__ import annotations

from io import BytesIO
import time
from uuid import uuid4

from app.core.config import settings


class MediaStorageUnavailable(RuntimeError):
    """Raised when the managed media provider cannot accept an upload."""


def _require_cloudinary_credentials() -> tuple[str, str, str, str]:
    cloud_name = settings.cloudinary_cloud_name
    api_key = settings.cloudinary_api_key
    api_secret = settings.cloudinary_api_secret
    if not all((cloud_name, api_key, api_secret)):
        raise MediaStorageUnavailable("Cloudinary is not configured.")
    folder = settings.cloudinary_menu_folder or "noirise/menu-items"
    return cloud_name, api_key, api_secret, folder


def create_menu_image_upload_signature() -> dict[str, str | int]:
    """Sign parameters for a short-lived direct browser upload to Cloudinary."""
    cloud_name, api_key, api_secret, folder = _require_cloudinary_credentials()
    try:
        import cloudinary.utils

        timestamp = int(time.time())
        public_id = uuid4().hex
        params_to_sign = {
            "folder": folder,
            "public_id": public_id,
            "timestamp": timestamp,
        }
        signature = cloudinary.utils.api_sign_request(params_to_sign, api_secret)
    except MediaStorageUnavailable:
        raise
    except Exception as exc:
        raise MediaStorageUnavailable("Failed to sign Cloudinary upload.") from exc

    return {
        "cloud_name": cloud_name,
        "api_key": api_key,
        "timestamp": timestamp,
        "folder": folder,
        "public_id": public_id,
        "signature": signature,
        "upload_url": f"https://api.cloudinary.com/v1_1/{cloud_name}/image/upload",
    }


def upload_menu_image(contents: bytes) -> str:
    """Store one menu image in Cloudinary and return its HTTPS delivery URL."""
    cloud_name, api_key, api_secret, folder = _require_cloudinary_credentials()

    try:
        # Import lazily so read-only API requests and local test suites remain
        # usable until the deployment dependency is installed.
        import cloudinary
        import cloudinary.uploader

        cloudinary.config(
            cloud_name=cloud_name,
            api_key=api_key,
            api_secret=api_secret,
            secure=True,
        )
        result = cloudinary.uploader.upload(
            BytesIO(contents),
            resource_type="image",
            folder=folder,
            public_id=uuid4().hex,
            overwrite=False,
            unique_filename=False,
            format="webp",
            transformation=[
                {"width": 1200, "height": 1200, "crop": "limit", "quality": "auto"}
            ],
        )
    except MediaStorageUnavailable:
        raise
    except Exception as exc:  # Cloudinary errors intentionally stay server-side.
        raise MediaStorageUnavailable("Cloudinary upload failed.") from exc

    secure_url = result.get("secure_url")
    if not isinstance(secure_url, str) or not secure_url.startswith("https://"):
        raise MediaStorageUnavailable("Cloudinary did not return a secure image URL.")
    return _optimize_delivery_url(secure_url)


def _optimize_delivery_url(url: str, width: int = 800) -> str:
    marker = "/image/upload/"
    if not url.startswith("https://res.cloudinary.com/") or marker not in url:
        return url
    prefix, rest = url.split(marker, 1)
    first_segment = rest.split("/", 1)[0]
    if any(token in first_segment for token in ("f_auto", "q_auto", "w_")):
        return url
    return f"{prefix}{marker}f_auto,q_auto,c_limit,w_{width}/{rest}"
