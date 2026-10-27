
import os
import secrets

from fastapi import APIRouter, Depends, File, UploadFile
from pydantic import BaseModel, Field

from app.db import get_connection
from app.form_checks import (
    MAX_PHOTO_BYTES,
    check_full_name,
    check_photo,
    check_profile_form,
)
from app.security import fail, get_current_user, require_role
from app.user_queries import (
    get_options,
    get_photo_path,
    get_profile,
    get_student,
    list_students,
    save_photo_path,
    save_profile,
    update_full_name,
)

router = APIRouter()

BACKEND_FOLDER = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UPLOADS_FOLDER = os.path.join(BACKEND_FOLDER, "uploads")
PHOTO_FOLDER = os.path.join(UPLOADS_FOLDER, "photos")


class ProfileData(BaseModel):
    full_name: str = Field(default="", max_length=200)
    bio: str = Field(default="", max_length=160)
    domains: list[str] = Field(default=[], max_length=3)
    languages: list[str] = Field(default=[], max_length=10)
    skills: list[str] = Field(default=[], max_length=10)
    tools: list[str] = Field(default=[], max_length=10)
    is_visible: bool = True

    # looking_for_partner intentionally excluded


def user_with_photo(cur, user):
    photo_path = get_photo_path(cur, user["id"])
    photo_url = "/uploads/photos/" + photo_path if photo_path else None
    return {**user, "photo_url": photo_url}


def delete_photo_file(file_name):
    if file_name:
        try:
            os.remove(os.path.join(PHOTO_FOLDER, file_name))
        except FileNotFoundError:
            pass


@router.get("/options")
def options(user=Depends(get_current_user)):
    with get_connection() as conn:
        return get_options(conn.cursor())


@router.get("/me")
def my_profile(user=Depends(get_current_user)):
    with get_connection() as conn:
        cur = conn.cursor()
        profile = (
            get_profile(cur, user["id"])
            if user["role"] == "student"
            else None
        )
        return {"user": user_with_photo(cur, user), "profile": profile}


@router.put("/me")
def edit_my_profile(
    data: ProfileData,
    user=Depends(require_role("student")),
):
    bio, domains, languages, skills, tools = check_profile_form(data)

    full_name = (
        check_full_name(data.full_name)
        if data.full_name.strip()
        else user["full_name"]
    )

    completed = len(domains) >= 1 and len(languages) >= 1 and len(skills) >= 1

    with get_connection() as conn:
        cur = conn.cursor()

        update_full_name(cur, user["id"], full_name)

        save_profile(
            cur,
            user["id"],
            bio,
            domains,
            languages,
            skills,
            tools,
            data.is_visible,
            completed,
        )

        profile = get_profile(cur, user["id"])
        user = user_with_photo(
            cur,
            {**user, "full_name": full_name},
        )

    return {"user": user, "profile": profile}


@router.post("/photo")
def upload_photo(
    file: UploadFile = File(...),
    user=Depends(get_current_user),
):
    photo_bytes = file.file.read(MAX_PHOTO_BYTES + 1)
    extension = check_photo(photo_bytes)

    file_name = f"{user['id']}_{secrets.token_hex(8)}{extension}"

    os.makedirs(PHOTO_FOLDER, exist_ok=True)

    with open(os.path.join(PHOTO_FOLDER, file_name), "wb") as file_out:
        file_out.write(photo_bytes)

    with get_connection() as conn:
        cur = conn.cursor()
        old_file_name = get_photo_path(cur, user["id"])
        save_photo_path(cur, user["id"], file_name)
        user = user_with_photo(cur, user)

    delete_photo_file(old_file_name)

    return {"photo_url": user["photo_url"]}


@router.delete("/photo")
def remove_photo(user=Depends(get_current_user)):
    with get_connection() as conn:
        cur = conn.cursor()
        old_file_name = get_photo_path(cur, user["id"])
        save_photo_path(cur, user["id"], None)

    delete_photo_file(old_file_name)

    return {"photo_url": None}


# ------------------------------------------------------------
# Find Partner
# ------------------------------------------------------------

@router.get("/students")
def students(user=Depends(require_role("student"))):
    # Return other students whose profiles are complete and visible.
    with get_connection() as conn:
        return list_students(conn.cursor(), user["id"])


@router.get("/students/{student_id}")
def one_student(
    student_id: int,
    user=Depends(require_role("student")),
):
    # Return one student's profile card.
    with get_connection() as conn:
        student = get_student(
            conn.cursor(),
            student_id,
            user["id"],
        )

    if student is None:
        fail("Student not found", 404)

    return student
