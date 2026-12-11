import os
from datetime import datetime, timedelta, timezone
from typing import NoReturn

import bcrypt
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer

from app.db import get_connection   

_secret = os.getenv("SECRET_KEY")
if not _secret:
    raise RuntimeError("SECRET_KEY is missing in the .env file")
SECRET_KEY: str = _secret     
if len(SECRET_KEY.encode()) < 32:
    raise RuntimeError("SECRET_KEY must be at least 32 characters long")

TOKEN_HOURS = 8


def fail(message, code: int | None = 400) -> NoReturn:
    raise HTTPException(status_code=code or 400, detail=message)


def hash_password(password):
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def password_is_correct(password, saved_hash):
    if len(password.encode()) > 72:      # bcrypt reads only 72 bytes
        return False
    return bcrypt.checkpw(password.encode(), saved_hash.encode())


def create_token(user_id, role):
    return jwt.encode(
        {"sub": str(user_id), "role": role,
         "exp": datetime.now(timezone.utc) + timedelta(hours=TOKEN_HOURS)},
        SECRET_KEY,
        algorithm="HS256",
    )


def read_token(token):
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=["HS256"],
                             options={"require": ["exp", "sub"]})
        return int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        fail("Invalid or expired token, please log in again", 401)



bearer = HTTPBearer(auto_error=False)    


def get_current_user(credentials=Depends(bearer)):
    if credentials is None:
        fail("Please log in first", 401)

    user_id = read_token(credentials.credentials)

    with get_connection() as conn:
        row = conn.execute(
            "SELECT id, zab_id, full_name, email, role, campus, program, batch, is_active "
            "FROM users WHERE id = %s",
            (user_id,),
        ).fetchone()

    if row is None or not row[8]:
        fail("Account not found or disabled", 401)

    return {"id": row[0], "zab_id": row[1], "full_name": row[2], "email": row[3],
            "role": row[4], "campus": row[5], "program": row[6], "batch": row[7]}


def require_role(*allowed_roles):
    def check(user=Depends(get_current_user)):
        if user["role"] not in allowed_roles:
            fail("You are not allowed to do this", 403)
        return user
    return check