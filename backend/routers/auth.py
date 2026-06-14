"""
Company auth routes — signup and login via Supabase Auth.
All routes under /api/company/auth/*
"""
import os
from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel
from services.supabase_client import get_client

router = APIRouter()

COOKIE_NAME = "criterio_token"
COOKIE_MAX_AGE = 60 * 60 * 24 * 7  # 7 days in seconds


class AuthCredentials(BaseModel):
    email: str
    password: str


@router.post("/auth/signup", summary="Company signup")
def company_signup(body: AuthCredentials):
    """Register a new hiring manager account."""
    sb = get_client()
    try:
        res = sb.auth.sign_up({"email": body.email, "password": body.password})
        if res.user is None:
            raise HTTPException(status_code=400, detail="Signup failed — check email/password")

        # Create the company profile row tied to this auth user
        sb.table("companies").insert({"user_id": res.user.id}).execute()

        return {"message": "Account created.", "user_id": res.user.id}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/auth/login", summary="Company login")
def company_login(body: AuthCredentials, response: Response):
    """
    Login with email + password.
    Sets an httpOnly cookie (7-day expiry) — more secure than localStorage.
    Also returns the token in the body for clients that need it explicitly.
    """
    sb = get_client()
    try:
        res = sb.auth.sign_in_with_password({"email": body.email, "password": body.password})
        if res.session is None:
            raise HTTPException(status_code=401, detail="Invalid credentials")

        token = res.session.access_token

        # Set httpOnly cookie — JS cannot read this, prevents XSS token theft
        is_prod = os.getenv("RAILWAY_ENVIRONMENT") is not None
        response.set_cookie(
            key=COOKIE_NAME,
            value=token,
            httponly=True,
            secure=is_prod,     # HTTPS only in production; False in local dev
            samesite="lax",
            max_age=COOKIE_MAX_AGE,
        )

        return {
            "access_token": token,   # still returned so frontend can store user_id etc.
            "user_id": res.user.id,
            "email": res.user.email,
        }
    except Exception as e:
        raise HTTPException(status_code=401, detail=str(e))


@router.post("/auth/logout", summary="Company logout")
def company_logout(response: Response):
    """Clear the auth cookie."""
    response.delete_cookie(key=COOKIE_NAME, httponly=True, secure=True, samesite="lax")
    return {"message": "Logged out"}


@router.post("/auth/magic-link", summary="Send candidate magic link")
def send_magic_link(email: str):
    """Passwordless login for candidates — sends a magic link to check status."""
    sb = get_client()
    try:
        sb.auth.sign_in_with_otp({"email": email})
        return {"message": "Magic link sent — check your email"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
