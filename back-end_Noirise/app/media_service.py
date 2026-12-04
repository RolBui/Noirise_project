"""Media storage helpers shared by authenticated upload endpoints."""

from __future__ import annotations

from io import BytesIO
from uuid import uuid4

from app.core.config import settings


class MediaStorageUnavailable(RuntimeError):
    """Raised when the managed media provider cannot accept an upload."""


def upload_menu_image(contents: bytes) -> str:
    """Store one menu image in Cloudinary and return its HTTPS delivery URL."""
    if not all(
        (
            settings.cloudinary_cloud_name,
            settings.cloudinary_api_key,
            settings.cloudinary_api_secret,
        )
    ):
        raise MediaStorageUnavailable("Cloudinary is not configured.")

    try:
        # Import lazily so read-only API requests and local test suites remain
        # usable until the deployment dependency is installed.
        import cloudinary
        import cloudinary.uploader

        cloudinary.config(
            cloud_name=settings.cloudinary_cloud_name,
            api_key=settings.cloudinary_api_key,
            api_secret=settings.cloudinary_api_secret,
            secure=True,
        )
        result = cloudinary.uploader.upload(
            BytesIO(contents),
            resource_type="image",
            folder=settings.cloudinary_menu_folder or "noirise/menu-items",
            public_id=uuid4().hex,
            overwrite=False,
            unique_filename=False,
        )
    except MediaStorageUnavailable:
        raise
    except Exception as exc:  # Cloudinary errors intentionally stay server-side.
        raise MediaStorageUnavailable("Cloudinary upload failed.") from exc

    secure_url = result.get("secure_url")
    if not isinstance(secure_url, str) or not secure_url.startswith("https://"):
        raise MediaStorageUnavailable("Cloudinary did not return a secure image URL.")
    return secure_url
