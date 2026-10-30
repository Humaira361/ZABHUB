from datetime import datetime, timezone

import psycopg
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.db import get_connection
from app.form_checks import CURRENT_BATCH, check_signup_form
from app.limiter import limiter
from app.otp import (
    MAX_OTP_TRIES,
    RESEND_SECONDS,
    add_wrong_try,
    delete_pending,
    find_pending,
    hash_otp,
    make_otp,
    new_code_for_pending,
    otp_is_correct,
    save_pending,
    send_otp_email,
)
from app.security import (
    create_token,
    fail,
    get_current_user,
    hash_password,
    password_is_correct,
)
from app.user_queries import (
    add_wrong_attempt,
    campus_exists,
    find_in_staff_list,
    find_user_for_login,
    has_fyp_result,
    insert_empty_profile,
    insert_user,
    lock_account,
    reset_wrong_attempts,
)

FYP_DONE_SIGNUP = "You have already completed your FYP and cannot signup."
FYP_DONE_LOGIN = "You have already completed your FYP. You cannot login again."
NOT_ELIGIBLE_LOGIN = "You are not eligible to log in yet."

router = APIRouter()

MAX_WRONG_ATTEMPTS = 5
LOCK_MINUTES = 15

STAFF_MISMATCH = (
    "Signup failed. Please check your details and try again."
)


# ------------------------------------------------------------ OTP email


def send_code_or_fail(email, otp):
    try:
        send_otp_email(email, otp)
    except RuntimeError:
        fail(
            "The e-mail could not be sent. Please try again later",
            503,
        )


# ---------------------------------------------------------------- signup


class SignupData(BaseModel):
    zab_id: str = Field(max_length=20)
    full_name: str = Field(max_length=120)
    email: str = Field(max_length=255)
    campus: str = Field(max_length=50)
    role: str = Field(max_length=20)
    program: str = Field(max_length=20)
    password: str = Field(max_length=200)
    confirm_password: str = Field(max_length=200)
    batch: str | None = Field(default=None, max_length=20)


def check_against_staff_list(cur, data, zab_id, email):
    staff = find_in_staff_list(cur, zab_id)

    if data.role == "student":
        if staff is not None:
            fail(STAFF_MISMATCH)
        return

    if (
        staff is None
        or staff["role"] != data.role
        or (
            staff["program"] is not None
            and staff["program"] != data.program
        )
        or staff["campus"] != data.campus
        or staff["email"].lower() != email
    ):
        fail(STAFF_MISMATCH)

    if staff["is_registered"]:
        fail(
            "This ZAB ID is already registered. Please log in",
            409,
        )


@router.post("/signup")
@limiter.limit("10/minute")
def signup(request: Request, data: SignupData):
    zab_id = data.zab_id.strip()
    email = data.email.strip().lower()
    full_name = " ".join(data.full_name.split())

    check_signup_form(data, zab_id, email, full_name)

    # A student whose FYP result is already uploaded cannot sign up.
    # This is checked before anything else is saved, so no OTP is e-mailed.
    if data.role == "student":
        with get_connection() as conn:
            if has_fyp_result(conn.cursor(), zab_id):
                fail(FYP_DONE_SIGNUP, 403)

    password_hash = hash_password(data.password)
    batch = data.batch.strip() if data.role == "student" else None

    try:
        with get_connection() as conn:
            cur = conn.cursor()

            if not campus_exists(cur, data.campus):
                fail("Please choose a valid campus")

            check_against_staff_list(cur, data, zab_id, email)

            # Validate database constraints without creating an account.
            insert_user(
                cur,
                zab_id,
                email,
                full_name,
                data.campus,
                data.program,
                batch,
                password_hash,
                data.role,
            )
            conn.rollback()

    except psycopg.errors.UniqueViolation:
        fail(
            "An account with this ZAB ID or e-mail already exists",
            409,
        )
    except psycopg.errors.RaiseException as e:
        message = e.diag.message_primary

        if data.role == "student":
            fail(message)

        if "already registered" in message:
            fail(
                "This ZAB ID is already registered. Please log in",
                409,
            )

        fail(STAFF_MISMATCH)
    except psycopg.Error:
        fail(
            "Signup failed. Please check your details and try again."
        )

    otp = make_otp()

    form_data = {
        "zab_id": zab_id,
        "email": email,
        "full_name": full_name,
        "campus": data.campus,
        "program": data.program,
        "batch": batch,
        "password_hash": password_hash,
        "role": data.role,
    }

    # Save the pending signup and send the OTP in the same transaction.
    with get_connection() as conn:
        cur = conn.cursor()

        save_pending(
            cur,
            email,
            hash_otp(email, otp),
            form_data,
        )

        send_code_or_fail(email, otp)

    return {
        "message": "A verification code was sent to your e-mail",
        "email": email,
    }


# ------------------------------------------------------------ verify OTP


class VerifyData(BaseModel):
    email: str = Field(max_length=255)
    otp: str = Field(max_length=10)


class ResendData(BaseModel):
    email: str = Field(max_length=255)


def check_otp(email, otp):
    # Return errors after the transaction exits so updates commit.
    with get_connection() as conn:
        cur = conn.cursor()
        row = find_pending(cur, email)

        if row is None:
            return (
                None,
                "No sign-up is waiting for this e-mail. Please sign up again",
                400,
            )

        if row["expired"]:
            delete_pending(cur, email)
            return (
                None,
                "The code has expired. Please sign up again",
                400,
            )

        if row["wrong_tries"] >= MAX_OTP_TRIES:
            delete_pending(cur, email)
            return (
                None,
                "Too many wrong codes. Please sign up again",
                429,
            )

        if not otp_is_correct(email, otp.strip(), row["otp_hash"]):
            add_wrong_try(cur, email)

            updated_row = find_pending(cur, email)

            if updated_row["wrong_tries"] >= MAX_OTP_TRIES:
                delete_pending(cur, email)
                return (
                    None,
                    "Too many wrong codes. Please sign up again",
                    429,
                )

            return (
                None,
                "Wrong code. Please try again",
                400,
            )

        return row["form_data"], None, None


@router.post("/verify-otp", status_code=201)
@limiter.limit("10/minute")
def verify_otp(request: Request, data: VerifyData):
    email = data.email.strip().lower()

    form, message, code = check_otp(email, data.otp)

    if message:
        fail(message, code)

    try:
        with get_connection() as conn:
            cur = conn.cursor()

            user_id = insert_user(
                cur,
                form["zab_id"],
                form["email"],
                form["full_name"],
                form["campus"],
                form["program"],
                form["batch"],
                form["password_hash"],
                form["role"],
            )

            if form["role"] == "student":
                insert_empty_profile(cur, user_id)

            delete_pending(cur, email)

    except psycopg.errors.UniqueViolation:
        fail(
            "An account with this ZAB ID or e-mail already exists",
            409,
        )
    except psycopg.errors.RaiseException as e:
        fail(e.diag.message_primary)
    except psycopg.Error:
        fail("Signup failed. Please try again.")

    return {
        "message": "Account created",
        "user_id": user_id,
        "role": form["role"],
    }


# -------------------------------------------------------------- resend OTP


@router.post("/resend-otp")
@limiter.limit("5/minute")
def resend_otp(request: Request, data: ResendData):
    email = data.email.strip().lower()
    return_message = None

    with get_connection() as conn:
        cur = conn.cursor()
        row = find_pending(cur, email)

        if row is None:
            return_message = (
                "No sign-up is waiting for this e-mail. Please sign up again",
                400,
            )

        elif row["wrong_tries"] >= MAX_OTP_TRIES:
            delete_pending(cur, email)

            return_message = (
                "Too many wrong codes. Please sign up again",
                429,
            )

        elif row["seconds_since_sent"] < RESEND_SECONDS:
            wait = int(
                RESEND_SECONDS - row["seconds_since_sent"]
            ) + 1

            return_message = (
                "Please wait %d seconds before asking for a new code"
                % wait,
                429,
            )

        else:
            otp = make_otp()

            updated = new_code_for_pending(
                cur,
                email,
                hash_otp(email, otp),
            )

            if not updated:
                return_message = (
                    "No sign-up is waiting for this e-mail. Please sign up again",
                    400,
                )
            else:
                send_code_or_fail(email, otp)

    if return_message:
        fail(*return_message)

    return {"message": "A new code was sent"}


# ------------------------------------------------------------------- login


class LoginData(BaseModel):
    zab_id: str = Field(max_length=20)
    campus: str = Field(max_length=50)
    password: str = Field(max_length=200)


def check_login(data):
    # Return errors so failed login attempts are committed.
    with get_connection() as conn:
        cur = conn.cursor()

        user = find_user_for_login(
            cur,
            data.zab_id.strip(),
            data.campus,
        )

        if user is None:
            return (
                None,
                "Invalid ZAB ID, campus or password",
                401,
            )

        if not user["is_active"]:
            return (
                None,
                "Invalid ZAB ID, campus or password",
                401,
            )

        if (
            user["locked_until"] is not None
            and user["locked_until"] > datetime.now(timezone.utc)
        ):
            return (
                None,
                "Too many wrong attempts. Please try again later",
                429,
            )

        if not password_is_correct(
            data.password,
            user["password_hash"],
        ):
            wrong = add_wrong_attempt(cur, user["id"])

            if wrong >= MAX_WRONG_ATTEMPTS:
                lock_account(cur, user["id"], LOCK_MINUTES)

            return (
                None,
                "Invalid ZAB ID, campus or password",
                401,
            )

        reset_wrong_attempts(cur, user["id"])

        # Eligibility is checked after the password, so a wrong password never shows it.
        if user["role"] == "student":
            batch = user["batch"]

            if batch and batch.isdigit() and int(batch) > CURRENT_BATCH:
                return None, NOT_ELIGIBLE_LOGIN, 403

            if has_fyp_result(cur, data.zab_id.strip()):
                return None, FYP_DONE_LOGIN, 403

        return user, None, None


@router.post("/login")
@limiter.limit("10/minute")
def login(request: Request, data: LoginData):
    user, message, code = check_login(data)

    if message:
        fail(message, code)

    return {
        "access_token": create_token(user["id"], user["role"]),
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "full_name": user["full_name"],
            "role": user["role"],
            "campus": user["campus"],
        },
    }


# --------------------------------------------------------------------- me


@router.get("/me")
def me(user=Depends(get_current_user)):
    profile_completed = False

    if user["role"] == "student":
        with get_connection() as conn:
            cur = conn.cursor()

            cur.execute(
                """
                SELECT profile_completed
                FROM student_profiles
                WHERE user_id = %s
                """,
                (user["id"],),
            )

            row = cur.fetchone()

            if row and row[0]:
                profile_completed = True

    return {
        **user,
        "profile_completed": profile_completed,
    }