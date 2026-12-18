"""Idea overlap checker (SRS 4.8), first version: compares an idea only with the archive.

The archive is read with read_archive() (backend/project_archive_<year>.csv), the same data the
Archive page shows. A small pre-trained model turns every text into 384 numbers (a vector); two
texts about the same thing get vectors that point the same way (cosine similarity).
No training is needed. The model is downloaded once, on the first check (about 90 MB).
"""
import hashlib
import threading

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.archive import read_archive
from app.security import get_current_user

router = APIRouter()

MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"   # 384 numbers per text

# Levels by the best match. Tune these two numbers after testing with real ideas.
MEDIUM_FROM = 50.0    # best match below this  -> Low
HIGH_FROM = 75.0      # best match from this   -> High (between the two -> Medium)
TOP_N = 5
MIN_DESCRIPTION = 30  # characters

_lock = threading.Lock()
_model = None
_cache = {"key": None, "projects": [], "vectors": None}


def _get_model():
    global _model
    if _model is None:
        try:
            from fastembed import TextEmbedding
        except ImportError:
            raise HTTPException(503, "The comparison service is not installed (pip install fastembed).")
        _model = TextEmbedding(model_name=MODEL_NAME)
    return _model


def _embed(texts):
    import numpy as np
    vectors = np.array(list(_get_model().embed(texts)), dtype="float32")
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return vectors / norms            # length 1, so a dot product is the cosine similarity


def _archive_vectors():
    """Vectors of all archive projects; recomputed only when the CSV files change."""
    projects = read_archive()
    text = [f"{p['project_name']}. {p['description']}" for p in projects]
    key = hashlib.md5("\n".join(text).encode("utf-8")).hexdigest()
    with _lock:
        if _cache["key"] != key:
            _cache["vectors"] = _embed(text) if text else None
            _cache["projects"] = projects
            _cache["key"] = key
        return _cache["projects"], _cache["vectors"]


def level_for(best_percent):
    if best_percent >= HIGH_FROM:
        return "High"
    if best_percent >= MEDIUM_FROM:
        return "Medium"
    return "Low"


class IdeaIn(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(max_length=4000)


@router.post("")
def check_idea(data: IdeaIn, user=Depends(get_current_user)):
    role = user.get("role") if isinstance(user, dict) else getattr(user, "role", None)
    if role and role != "student":
        raise HTTPException(403, "Only students can check an idea.")

    title = data.title.strip()
    description = data.description.strip()
    if len(description) < MIN_DESCRIPTION:
        raise HTTPException(400, f"Please write a longer description (at least {MIN_DESCRIPTION} characters).")

    projects, vectors = _archive_vectors()
    if vectors is None or not projects:
        raise HTTPException(503, "The project archive is empty, so nothing can be compared yet.")

    query = _embed([f"{title}. {description}"])[0]
    scores = vectors @ query                                   # cosine similarity per project
    order = scores.argsort()[::-1][:TOP_N]

    matches = []
    for i in order:
        p = projects[int(i)]
        percent = round(max(0.0, float(scores[int(i)])) * 100, 1)
        matches.append({
            "project_name": p["project_name"],
            "batches": p["batches"],
            "domains": p["domains"],
            "fyp_year": p["fyp_year"],
            "description": p["description"][:300],
            "similarity": percent,
        })

    best = matches[0]["similarity"] if matches else 0.0
    return {
        "level": level_for(best),
        "best_match": best,
        "matches": matches,
        "archive_size": len(projects),
    }
