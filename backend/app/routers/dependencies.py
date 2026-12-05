"""Dependencies shared by several routers."""

from typing import Optional

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import verify_token
from app.db.connection import get_db
from app.services.user_service import UserService

from app.models.user import User
from app.routers.auth import get_current_user


def get_current_admin(current_user: User = Depends(get_current_user)) -> User:
    """Verify user has admin privileges."""
    is_staff = getattr(current_user, "is_staff", False)
    is_superuser = getattr(current_user, "is_superuser", False)

    if not (is_staff or is_superuser):
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user


_optional_bearer = HTTPBearer(auto_error=False)


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_optional_bearer),
    db: Session = Depends(get_db),
) -> Optional[User]:
    """The signed-in user, or None for visitors and expired tokens (never an error)."""
    if not credentials:
        return None
    email = verify_token(credentials.credentials)
    user = UserService.get_user_by_email(db, email=email) if email else None
    return user if user and getattr(user, "is_active", True) else None


def is_admin(user: Optional[User]) -> bool:
    return bool(user and (getattr(user, "is_staff", False) or getattr(user, "is_superuser", False)))
