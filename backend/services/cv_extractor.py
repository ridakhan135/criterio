"""
CV text extraction — pull plain text from a PDF stored in Supabase Storage.
"""

import io

from pypdf import PdfReader

from services.supabase_client import get_client


def _path_from_url(cv_url: str) -> str:
    """Stored cv_url looks like .../storage/v1/object/public/cvs/<path>."""
    marker = "/cvs/"
    if marker not in cv_url:
        raise ValueError("Unrecognised CV URL")
    return cv_url.split(marker, 1)[1].split("?", 1)[0]


def extract_text_from_bytes(data: bytes) -> str:
    """Extract plain text from raw PDF bytes (e.g. an in-memory upload)."""
    reader = PdfReader(io.BytesIO(data))
    pages = [page.extract_text() or "" for page in reader.pages]
    return "\n".join(pages).strip()


def extract_text_from_cv(cv_url: str) -> str:
    """Download the PDF from storage and return its plain text."""
    sb = get_client()
    path = _path_from_url(cv_url)
    data = sb.storage.from_("cvs").download(path)  # bytes
    return extract_text_from_bytes(data)
