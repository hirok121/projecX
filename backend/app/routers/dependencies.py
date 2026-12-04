"""Dependencies shared by several routers."""

from fastapi import Depends, HTTPException

from app.models.user import User
from app.routers.auth import get_current_user


def get_current_admin(current_user: User = Depends(get_current_user)) -> User:
    """Verify user has admin privileges."""
    is_staff = getattr(current_user, "is_staff", False)
    is_superuser = getattr(current_user, "is_superuser", False)

    if not (is_staff or is_superuser):
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user
