"""Upload legacy /media/menu-items files to Cloudinary and update their DB URLs.

Run only while the old local ``back-end_Noirise/media`` directory is still
available. The script skips external URLs and missing files, so it can safely
be run again after an interruption.
"""

from __future__ import annotations

import sys
from pathlib import Path


BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

from app import models  # noqa: E402
from app.core.config import BACKEND_ROOT as APP_BACKEND_ROOT  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.media_service import MediaStorageUnavailable, upload_menu_image  # noqa: E402


def local_media_path(image_url: str) -> Path | None:
    if not image_url.startswith("/media/"):
        return None
    media_root = (APP_BACKEND_ROOT / "media").resolve()
    candidate = (media_root / image_url.removeprefix("/media/")).resolve()
    try:
        candidate.relative_to(media_root)
    except ValueError:
        return None
    return candidate


def main() -> None:
    db = SessionLocal()
    migrated = skipped = 0
    try:
        for item in db.query(models.MenuItem).order_by(models.MenuItem.name):
            image_url = item.image_url or ""
            path = local_media_path(image_url)
            if path is None:
                skipped += 1
                continue
            if not path.is_file():
                print(f"SKIP missing file: {path}")
                skipped += 1
                continue
            try:
                item.image_url = upload_menu_image(path.read_bytes())
                db.add(item)
                db.commit()
                migrated += 1
                # IDs are ASCII-safe in Windows terminals with legacy code pages.
                print(f"MIGRATED {item.id}")
            except MediaStorageUnavailable as exc:
                db.rollback()
                raise RuntimeError("Cloudinary is not ready; no further images were migrated.") from exc
    finally:
        db.close()
    print(f"Done. Migrated: {migrated}. Skipped: {skipped}.")


if __name__ == "__main__":
    main()
