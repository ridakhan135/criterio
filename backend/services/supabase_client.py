import os
import time
from typing import Optional

import httpx
from supabase import Client, create_client

_client: Optional[Client] = None


def _options():
    """Best-effort client options — longer PostgREST timeout for heavy reads.
    (The SDK doesn't expose httpx pool limits, so transient pool errors under
    concurrency are handled with `with_retry` + the frontend GET retry instead.)"""
    try:
        from supabase.lib.client_options import ClientOptions

        return ClientOptions(postgrest_client_timeout=30, storage_client_timeout=30)
    except Exception:
        return None


def with_retry(fn, attempts=3, delay=0.2):
    """Retry a Supabase call on transient httpx pool/read errors (macOS EAGAIN
    under thread concurrency surfaces as httpx.TransportError)."""
    last = None
    for i in range(attempts):
        try:
            return fn()
        except (httpx.TransportError, httpx.HTTPError) as e:
            last = e
            time.sleep(delay * (i + 1))
    raise last


def get_client() -> Client:
    """Service-role client for privileged DB access (bypasses RLS).

    IMPORTANT: never call `.auth.sign_in_*` / `.auth.sign_up` / `.auth.get_user`
    on this client. Those GoTrue calls overwrite the underlying PostgREST
    Authorization header with the *user's* token, which silently downgrades
    every subsequent table write from service_role to that user — making
    privileged inserts fail RLS. Use `get_auth_client()` for user auth instead.
    Admin calls (`.auth.admin.*`) are fine here — they require the service key.
    """
    global _client
    if _client is None:
        url = os.environ["SUPABASE_URL"]
        key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
        opts = _options()
        _client = create_client(url, key, opts) if opts else create_client(url, key)
    return _client


def get_auth_client() -> Client:
    """Fresh anon-key client for user GoTrue operations (sign in/up, get_user).

    Returned per-call so auth state never leaks into the shared service client
    (or across concurrent requests). The anon key is the correct key for
    user-facing auth flows.
    """
    url = os.environ["SUPABASE_URL"]
    key = os.environ["SUPABASE_ANON_KEY"]
    return create_client(url, key)
