import hashlib
import hmac
import os
import secrets
import smtplib

from email.message import EmailMessage

from psycopg.types.json import Json

from app.security import SECRET_KEY


RESEND_SECONDS = 60
OTP_MINUTES = 10
MAX_OTP_TRIES = 5


def make_otp():
    """Generate a secure, six-digit OTP."""
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_otp(email, otp):
    """Store a keyed HMAC hash instead of the actual OTP."""
    message = f"{email.strip().lower()}:{otp}".encode("utf-8")

    return hmac.new(
        SECRET_KEY.encode("utf-8"),
        message,
        hashlib.sha256,
    ).hexdigest()


def otp_is_correct(email, otp, saved_hash):
    """Validate the format and compare OTP hashes safely."""
    if not isinstance(otp, str):
        return False

    if len(otp) != 6 or not otp.isdigit():
        return False

    return hmac.compare_digest(
        hash_otp(email, otp),
        saved_hash,
    )


def send_otp_email(to_email, otp):
    """
    Send email using SMTP.

    OTP is printed only when OTP_TEST_MODE=true.
    This option must only be used for local development.
    """
    mail_user = os.getenv("MAIL_USER")
    mail_password = os.getenv("MAIL_PASSWORD")

    if not mail_user or not mail_password:
        if os.getenv("OTP_TEST_MODE", "").lower() == "true":
            print(
                f"LOCAL TEST MODE: OTP for {to_email} is {otp}"
            )
            return

        raise RuntimeError(
            "Email settings are missing. Configure MAIL_USER and MAIL_PASSWORD."
        )

    message = EmailMessage()
    message["Subject"] = "ZabHub signup verification code"
    message["From"] = mail_user
    message["To"] = to_email
    message.set_content(
        f"Your ZabHub verification code is {otp}.\n\n"
        f"It expires in {OTP_MINUTES} minutes. "
        "If you did not request this code, ignore this email."
    )

    try:
        with smtplib.SMTP(
            os.getenv("MAIL_HOST", "smtp.gmail.com"),
            int(os.getenv("MAIL_PORT", "587")),
            timeout=15,
        ) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(mail_user, mail_password)
            server.send_message(message)

    except (smtplib.SMTPException, OSError, ValueError) as exc:
        raise RuntimeError("OTP email could not be sent.") from exc


def save_pending(cur, email, otp_hash, form_data):
    """Create or replace the pending signup for this email."""
    cur.execute(
        """
        INSERT INTO signup_otps
            (email, otp_hash, form_data, wrong_tries,
             expires_at, created_at, sent_at)
        VALUES
            (%s, %s, %s, 0,
             now() + make_interval(mins => %s), now(), now())
        ON CONFLICT (email) DO UPDATE
        SET otp_hash = EXCLUDED.otp_hash,
            form_data = EXCLUDED.form_data,
            wrong_tries = 0,
            expires_at = EXCLUDED.expires_at,
            created_at = now(),
            sent_at = now()
        """,
        (email, otp_hash, Json(form_data), OTP_MINUTES),
    )


def find_pending(cur, email):
    """Retrieve pending signup details and OTP timing."""
    cur.execute(
        """
        SELECT otp_hash, form_data, wrong_tries,
               expires_at < now(),
               EXTRACT(EPOCH FROM now() - sent_at)
        FROM signup_otps
        WHERE email = %s
        """,
        (email,),
    )

    row = cur.fetchone()

    if row is None:
        return None

    return {
        "otp_hash": row[0],
        "form_data": row[1],
        "wrong_tries": row[2],
        "expired": row[3],
        "seconds_since_sent": float(row[4]),
    }


def new_code_for_pending(cur, email, otp_hash):
    """Replace a pending code and reset its expiry. Wrong tries are NOT reset."""
    cur.execute(
        """
        UPDATE signup_otps
        SET otp_hash = %s,
            sent_at = now(),
            expires_at = now() + make_interval(mins => %s)
        WHERE email = %s
        """,
        (otp_hash, OTP_MINUTES, email),
    )

    return cur.rowcount == 1


def add_wrong_try(cur, email):
    """Increment the number of incorrect OTP attempts."""
    cur.execute(
        """
        UPDATE signup_otps
        SET wrong_tries = wrong_tries + 1
        WHERE email = %s
        """,
        (email,),
    )


def delete_pending(cur, email):
    """Delete a pending signup."""
    cur.execute(
        "DELETE FROM signup_otps WHERE email = %s",
        (email,),
    )