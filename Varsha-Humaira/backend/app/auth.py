from datetime import datetime, timezone

import psycopg
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.db import get_connection
from app.form_checks import check_signup_form
from app.limiter import limiter
from app.security import create_token, fail, get_current_user, hash_password, password_is_correct
from app.user_queries import (add_wrong_attempt, campus_exists, find_in_staff_list,
                              find_user_for_login, insert_empty_profile, insert_user,
                              lock_account, reset_wrong_attempts)

router = APIRouter()

MAX_WRONG_ATTEMPTS = 5     # after 5 wrong passwords the account is locked
LOCK_MINUTES = 15

# one message for every staff mistake, so a stranger cannot find out who is on the list
STAFF_MISMATCH = "Signup failed. Please check your details and try again."


# ---------------------------------------------------------------- signup

# the fields the signup form sends (max_length stops very long input)
class SignupData(BaseModel):
    zab_id: str = Field(max_length=20)
    full_name: str = Field(max_length=120)
    email: str = Field(max_length=255)
    campus: str = Field(max_length=50)
    role: str = Field(max_length=20)             # student / supervisor / coordinator
    program: str = Field(max_length=20)          # BSCS / BSSE
    password: str = Field(max_length=200)
    confirm_password: str = Field(max_length=200)
    batch: str | None = Field(default=None, max_length=20)   # only students have a batch


def check_against_staff_list(cur, data, zab_id, email):
    # a student must NOT be on the staff list
    # a supervisor or coordinator must be on it, and everything he typed must match
    staff = find_in_staff_list(cur, zab_id)

    if data.role == "student":
        if staff is not None:
            fail(STAFF_MISMATCH)
        return

    if (staff is None
            or staff["role"] != data.role
            or (staff["program"] is not None and staff["program"] != data.program)
            or staff["campus"] != data.campus
            or staff["email"].lower() != email):
        fail(STAFF_MISMATCH)

    # only a person whose details all match is told the account exists
    if staff["is_registered"]:
        fail("This ZAB ID is already registered. Please log in", 409)


@router.post("/signup", status_code=201)
@limiter.limit("10/minute")
def signup(request: Request, data: SignupData):
    zab_id = data.zab_id.strip()
    email = data.email.strip().lower()
    full_name = " ".join(data.full_name.split())    # removes extra spaces

    check_signup_form(data, zab_id, email, full_name)

    password_hash = hash_password(data.password)    # we never save the real password
    batch = data.batch.strip() if data.role == "student" else None

    try:
        # "with" saves everything if all is fine, and undoes everything on any error
        with get_connection() as conn:
            cur = conn.cursor()

            if not campus_exists(cur, data.campus):
                fail("Please choose a valid campus")

            check_against_staff_list(cur, data, zab_id, email)

            user_id = insert_user(cur, zab_id, email, full_name, data.campus,
                                  data.program, batch, password_hash, data.role)
            if data.role == "student":
                insert_empty_profile(cur, user_id)

    except psycopg.errors.UniqueViolation:
        fail("An account with this ZAB ID or e-mail already exists", 409)
    except psycopg.errors.RaiseException as e:
        # rules written inside the database (e-mail format, 7 digit ID ...)
        message = e.diag.message_primary
        if data.role == "student":
            fail(message)
        if "already registered" in message:      # two signups at the same moment
            fail("This ZAB ID is already registered. Please log in", 409)
        fail(STAFF_MISMATCH)
    except psycopg.Error:
        fail("Signup failed. Please check your details and try again.")
    return {"message": "Account created", "user_id": user_id, "role": data.role}


# ----------------------------------------------------------------- login

class LoginData(BaseModel):
    zab_id: str = Field(max_length=20)
    campus: str = Field(max_length=50)
    password: str = Field(max_length=200)


def check_login(data):
    # gives back (user, None, None) if the login is right, or (None, message, code) if not
    # we return the problem and do not raise it here, because raising inside "with"
    # would undo the wrong-attempt count we just saved
    with get_connection() as conn:
        cur = conn.cursor()
        user = find_user_for_login(cur, data.zab_id.strip(), data.campus)

        if user is None:
            # same message as a wrong password, so nobody can find out which IDs exist
            return None, "Invalid ZAB ID, campus or password", 401
        if not user["is_active"]:
            return None, "Invalid ZAB ID, campus or password", 401
        if user["locked_until"] is not None and user["locked_until"] > datetime.now(timezone.utc):
            return None, "Too many wrong attempts. Please try again later", 429

        if not password_is_correct(data.password, user["password_hash"]):
            wrong = add_wrong_attempt(cur, user["id"])
            if wrong >= MAX_WRONG_ATTEMPTS:
                lock_account(cur, user["id"], LOCK_MINUTES)
            return None, "Invalid ZAB ID, campus or password", 401

        reset_wrong_attempts(cur, user["id"])
        return user, None, None


@router.post("/login")
@limiter.limit("10/minute")      # max 10 login tries per minute from one IP
def login(request: Request, data: LoginData):
    user, message, code = check_login(data)
    if message:
        fail(message, code)

    return {
        "access_token": create_token(user["id"], user["role"]),
        "token_type": "bearer",
        "user": {"id": user["id"], "full_name": user["full_name"],
                 "role": user["role"], "campus": user["campus"]},
    }


# ------------------------------------------------------------------ me

@router.get("/me")
def me(user=Depends(get_current_user)):
    # Yahan hum database se check kar rahe hain ke profile complete hui hai ya nahi
    profile_completed = False
    
    if user["role"] == "student":
        with get_connection() as conn:
            cur = conn.cursor()
            cur.execute("SELECT profile_completed FROM student_profiles WHERE user_id = %s", (user["id"],))
            row = cur.fetchone()
            if row and row[0]:
                profile_completed = True
                
    return {**user, "profile_completed": profile_completed}