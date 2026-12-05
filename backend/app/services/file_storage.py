"""
Uploaded images, kept on the same volume as the models (<ml_models_path>/uploads).

A stored file is named by a "reference" such as "blogs/my-post/3f2a....png". Blog and example
images are served openly at /files/<reference>. Patient scans live under "diagnosis/" and are
only served through the diagnosis route, which checks who is asking.
"""

import logging
import re
import shutil
import uuid
from pathlib import Path
from typing import Optional

from fastapi import HTTPException

from app.core.config import settings
from app.services.storage_service import StorageService

logger = logging.getLogger(__name__)

PUBLIC_FOLDERS = ("blogs", "classifiers")
FOLDERS = PUBLIC_FOLDERS + ("diagnosis",)
URL_PREFIX = "/files/"

MEDIA_TYPES = {
    ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
    ".gif": "image/gif", ".webp": "image/webp", ".bmp": "image/bmp",
}


def _root() -> Path:
    return Path(StorageService.BASE_DIR) / "uploads"


def _extension_of_content(data: bytes) -> Optional[str]:
    """What the bytes really are, whatever the file is called."""
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return ".gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    if data.startswith(b"BM"):
        return ".bmp"
    return None


def save(folder: str, filename: Optional[str], file_obj) -> str:
    """Store an uploaded image and return its reference. Refuses with a clear HTTP error."""
    allowed = ", ".join(sorted(MEDIA_TYPES))
    if Path(filename or "").suffix.lower() not in MEDIA_TYPES:
        raise HTTPException(status_code=400, detail=f"Invalid image type. Allowed: {allowed}")

    limit = settings.max_file_size
    data = file_obj.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(status_code=413, detail=f"The image is larger than {limit // (1024 * 1024)} MB.")
    extension = _extension_of_content(data)
    if not extension:
        raise HTTPException(status_code=400, detail="That file is not a readable image.")

    parts = [re.sub(r"[^A-Za-z0-9_-]+", "-", p).strip("-") or "item" for p in folder.split("/")]
    root = _root()
    root.mkdir(parents=True, exist_ok=True)
    # Models share this volume, so uploads stop while there is still room for them.
    if shutil.disk_usage(root).free - len(data) < settings.uploads_min_free_mb * 1024 * 1024:
        logger.error("Upload refused: the storage volume is nearly full")
        raise HTTPException(
            status_code=507,
            detail="The server's storage is full, so the image can't be saved. Please tell an administrator.",
        )

    reference = "/".join([*parts, f"{uuid.uuid4().hex}{extension}"])
    path = root / reference
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return reference


def url_for(reference: str) -> str:
    """The address of a public image, relative to the API."""
    return URL_PREFIX + reference


def local_path(reference: Optional[str]) -> Optional[Path]:
    """The file behind a reference, or None. Never leaves the uploads folder."""
    if not reference or "\\" in reference or ":" in reference:
        return None
    parts = reference.split("/")
    if parts[0] not in FOLDERS or any(p in ("", ".", "..") for p in parts):
        return None
    root = _root().resolve()
    path = (root / reference).resolve()
    return path if path.is_relative_to(root) and path.is_file() else None


def delete(value: Optional[str]) -> None:
    """Remove a stored image, given its reference or public address. Anything else is ignored."""
    if value and value.startswith(URL_PREFIX):
        value = value[len(URL_PREFIX):]
    path = local_path(value)
    if not path:
        return
    try:
        path.unlink()
    except OSError as e:
        logger.warning(f"Could not delete stored image {value}: {e}")
