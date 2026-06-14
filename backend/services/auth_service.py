"""
Auth middleware — verify Supabase JWT from httpOnly cookie or Bearer header.
Supports both so the API works from browser (cookie) and tools like curl/Postman (Bearer).
"""
import os
from fastapi import HTTPException, status, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi import Depends
from jose import jwt, JWTError
from typing import Optional

SUPABASE_JWT_SECRET = os.getenv("SUPABASE_JWT_SECRET", "")
COOKIE_NAME = "criterio_token"

security = HTTPBearer(auto_error=False)  # auto_error=False so cookie fallback works


def get_current_company(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
):
    """
    Extract and verify JWT from:
    1. httpOnly cookie  (browser requests)
    2. Authorization: Bearer <token>  (API / Postman)
    """
    token: Optional[str] = None

    # 1. Try cookie first
    token = request.cookies.get(COOKIE_NAME)

    # 2. Fall back to Bearer header
    if not token and credentials:
        token = credentials.credentials

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated — log in first",
        )

    try:
        payload = jwt.decode(
            token,
            SUPABASE_JWT_SECRET,
            algorithms=["HS256"],
            options={"verify_aud": False},
        )
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token — please log in again",
        )

    user_id: str = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Token missing subject")

    return {"user_id": user_id, "payload": payload}
