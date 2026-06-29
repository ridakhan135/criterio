"""
Auth middleware — verify the Supabase access token from an httpOnly cookie
or a Bearer header.

We verify the token by asking Supabase directly (auth.get_user) rather than
decoding the JWT signature locally. This works regardless of whether the
project uses the legacy HS256 secret or the newer asymmetric signing keys.
Supports both cookie (browser) and Bearer header (curl / Postman).
"""

from typing import Optional

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from services.supabase_client import get_auth_client

COOKIE_NAME = "criterio_token"

security = HTTPBearer(auto_error=False)  # auto_error=False so cookie fallback works


def get_current_company(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
):
    # 1. Try cookie first (browser), 2. fall back to Bearer header (API tools)
    token: Optional[str] = request.cookies.get(COOKIE_NAME)
    if not token and credentials:
        token = credentials.credentials

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated — log in first",
        )

    # Use an isolated auth client so verifying the user's token never mutates
    # the shared service-role client's PostgREST authorization.
    sb = get_auth_client()
    try:
        res = sb.auth.get_user(token)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token — please log in again",
        )

    if not res or not res.user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token — please log in again",
        )

    user = res.user
    return {
        "user_id": user.id,
        "payload": {"sub": user.id, "email": user.email},
    }
