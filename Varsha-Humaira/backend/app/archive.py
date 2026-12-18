import csv
from pathlib import Path

from fastapi import APIRouter, Depends

from app.security import get_current_user

router = APIRouter()

# The past projects. Every file named backend/project_archive_<year>.csv is read, so next year's
# file is picked up by just putting it in the backend folder (no database command, no code change).
# Columns: project_name, description, batch, domain, fyp_year
ARCHIVE_FOLDER = Path(__file__).resolve().parent.parent


def _split(text, separator):
    return [part.strip() for part in text.split(separator) if part.strip()]


def read_archive():
    projects = []
    for path in sorted(ARCHIVE_FOLDER.glob("project_archive_*.csv")):
        try:
            with open(path, newline="", encoding="utf-8-sig") as f:
                rows = list(csv.DictReader(f))
        except OSError:
            continue
        for r in rows:
            r = {(k or "").strip().lower(): (v or "").strip() for k, v in r.items()}
            if not r.get("project_name"):
                continue
            try:
                year = int(r.get("fyp_year") or 0) or None
            except ValueError:
                year = None
            projects.append({
                "project_name": r["project_name"],
                "description": r.get("description", ""),
                "batches": _split(r.get("batch", ""), "/"),     # "2021/2022" means two batches
                "domains": _split(r.get("domain", ""), ";"),    # "A; B" means two domains
                "fyp_year": year,
            })
    for number, project in enumerate(projects, 1):
        project["id"] = number
    return projects


@router.get("")
def list_archive(user=Depends(get_current_user)):
    # any logged-in person (student, supervisor, coordinator) may look at the archive
    return read_archive()
