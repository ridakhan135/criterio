"""
Local text embeddings via fastembed (ONNX, no PyTorch, no API key).
Used for semantic CV<->JD matching, find-similar, and dedup.

Model: BAAI/bge-small-en-v1.5 -> 384-dim vectors. The model is lazy-loaded
once per process (first call downloads ~130MB, then cached on disk).
"""

import math
from functools import lru_cache
from typing import List, Optional

MODEL_NAME = "BAAI/bge-small-en-v1.5"
EMBED_DIM = 384


@lru_cache(maxsize=1)
def _model():
    from fastembed import TextEmbedding

    return TextEmbedding(MODEL_NAME)


def embed_text(text: str) -> Optional[List[float]]:
    """Embed a single string. Returns None for empty input."""
    if not text or not text.strip():
        return None
    return embed_texts([text])[0]


def embed_texts(texts: List[str]) -> List[List[float]]:
    """Embed a batch of strings (order preserved)."""
    return [list(map(float, v)) for v in _model().embed(texts)]


def to_pgvector(vec: List[float]) -> str:
    """Serialize a vector to the pgvector text literal: '[0.1,0.2,...]'."""
    return "[" + ",".join(f"{x:.6f}" for x in vec) + "]"


def from_pgvector(val) -> Optional[List[float]]:
    """Parse a pgvector value coming back from PostgREST (string or list)."""
    if val is None:
        return None
    if isinstance(val, list):
        return [float(x) for x in val]
    s = str(val).strip().lstrip("[").rstrip("]")
    if not s:
        return None
    return [float(x) for x in s.split(",")]


def cosine(a: List[float], b: List[float]) -> float:
    """Cosine similarity in [-1, 1]."""
    if not a or not b:
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)


def match_pct(sim: float) -> int:
    """Map cosine similarity to a friendly 0-100 'match %'.
    bge embeddings of unrelated English text sit ~0.5+, so rescale from a
    0.45 floor to 0.95 ceiling for a more intuitive spread."""
    lo, hi = 0.45, 0.95
    pct = (sim - lo) / (hi - lo) * 100
    return max(0, min(100, round(pct)))
