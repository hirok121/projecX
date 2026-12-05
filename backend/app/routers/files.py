"""Public images: blog covers and model example images. Patient scans are not served here."""

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from app.services import file_storage

router = APIRouter(prefix="/files", tags=["files"])


@router.get("/{folder}/{path:path}")
def get_public_file(folder: str, path: str):
    stored = file_storage.local_path(f"{folder}/{path}") if folder in file_storage.PUBLIC_FOLDERS else None
    if not stored:
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(
        stored,
        media_type=file_storage.MEDIA_TYPES[stored.suffix],
        # Every upload gets a new name, so a browser may keep a copy.
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=86400"},
    )
