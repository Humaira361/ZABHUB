import os
import secrets

from fastapi import APIRouter, Depends, File, UploadFile
from pydantic import BaseModel, Field

from app.db import get_connection
from app.form_checks import MAX_PHOTO_BYTES, check_full_name, check_photo, check_profile_form
from app.security import get_current_user, require_role
from app.user_queries import (get_options, get_photo_path, get_profile, save_photo_path,
                              save_profile, update_full_name)

router = APIRouter()

# photos are saved in backend/uploads/photos (main.py makes the folder and serves it)
BACKEND_FOLDER = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UPLOADS_FOLDER = os.path.join(BACKEND_FOLDER, "uploads")
PHOTO_FOLDER = os.path.join(UPLOADS_FOLDER, "photos")


# the fields the edit-profile form sends (the lists are capped here only to stop huge input)
class ProfileData(BaseModel):
    full_name: str = Field(default="", max_length=200)     # empty = keep the old name
    bio: str = Field(default="", max_length=500)
    domains: list[str] = Field(default=[], max_length=30)
    skills: list[str] = Field(default=[], max_length=30)
    tools: list[str] = Field(default=[], max_length=30)
    is_visible: bool = True      # False = hide me from the partner finder


def user_with_photo(cur, user):
    # the user plus the web address of his photo (None if he has no photo)
    photo_path = get_photo_path(cur, user["id"])
    photo_url = "/uploads/photos/" + photo_path if photo_path else None
    return {**user, "photo_url": photo_url}


def delete_photo_file(file_name):
    if file_name:
        try:
            os.remove(os.path.join(PHOTO_FOLDER, file_name))
        except FileNotFoundError:
            pass      # already gone, nothing to do


@router.get("/options")
def options(user=Depends(get_current_user)):
    # dropdown choices for the profile form
    with get_connection() as conn:
        return get_options(conn.cursor())


@router.get("/me")
def my_profile(user=Depends(get_current_user)):
    # only students have a profile, for staff it is None
    with get_connection() as conn:
        cur = conn.cursor()
        profile = get_profile(cur, user["id"]) if user["role"] == "student" else None
        return {"user": user_with_photo(cur, user), "profile": profile}


@router.put("/me")
def edit_my_profile(data: ProfileData, user=Depends(require_role("student"))):
    bio, domains, skills, tools = check_profile_form(data)
    full_name = check_full_name(data.full_name) if data.full_name.strip() else user["full_name"]

    # complete = at least 1 domain and 1 skill (the database also checks this)
    completed = len(domains) >= 1 and len(skills) >= 1

    with get_connection() as conn:
        cur = conn.cursor()
        update_full_name(cur, user["id"], full_name)
        save_profile(cur, user["id"], bio, domains, skills, tools, data.is_visible, completed)
        profile = get_profile(cur, user["id"])
        user = user_with_photo(cur, {**user, "full_name": full_name})

    return {"user": user, "profile": profile}


# ----------------------------------------------------------------- photo

@router.post("/photo")
def upload_photo(file: UploadFile = File(...), user=Depends(get_current_user)):
    # read one byte more than the limit, so we can see if the file is too big
    photo_bytes = file.file.read(MAX_PHOTO_BYTES + 1)
    extension = check_photo(photo_bytes)

    # a random name, so nobody can guess the address of another photo
    file_name = f"{user['id']}_{secrets.token_hex(8)}{extension}"
    with open(os.path.join(PHOTO_FOLDER, file_name), "wb") as f:
        f.write(photo_bytes)

    with get_connection() as conn:
        cur = conn.cursor()
        old_file_name = get_photo_path(cur, user["id"])
        save_photo_path(cur, user["id"], file_name)
        user = user_with_photo(cur, user)

    delete_photo_file(old_file_name)       # the old photo is not needed any more
    return {"photo_url": user["photo_url"]}


@router.delete("/photo")
def remove_photo(user=Depends(get_current_user)):
    with get_connection() as conn:
        cur = conn.cursor()
        old_file_name = get_photo_path(cur, user["id"])
        save_photo_path(cur, user["id"], None)

    delete_photo_file(old_file_name)
    return {"photo_url": None}