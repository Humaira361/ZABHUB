import csv
from datetime import datetime, timedelta, timezone
from pathlib import Path


def campus_exists(cur, campus):
    cur.execute(
        "SELECT 1 FROM campuses WHERE name = %s",
        (campus,),
    )
    return cur.fetchone() is not None


def find_in_staff_list(cur, zab_id):
    cur.execute(
        """SELECT role, program, campus, email, is_registered
           FROM valid_zab_ids WHERE zab_id = %s""",
        (zab_id,),
    )
    row = cur.fetchone()

    if row is None:
        return None

    return dict(
        zip(
            ["role", "program", "campus", "email", "is_registered"],
            row,
        )
    )


def insert_user(
    cur,
    zab_id,
    email,
    full_name,
    campus,
    program,
    batch,
    password_hash,
    role,
):
    cur.execute(
        """INSERT INTO users
           (zab_id, email, full_name, campus, program, batch,
            password_hash, role)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
           RETURNING id""",
        (
            zab_id,
            email,
            full_name,
            campus,
            program,
            batch,
            password_hash,
            role,
        ),
    )
    return cur.fetchone()[0]


def insert_empty_profile(cur, user_id):
    cur.execute(
        "INSERT INTO student_profiles (user_id) VALUES (%s)",
        (user_id,),
    )


def find_user_for_login(cur, zab_id, campus):
    cur.execute(
        """SELECT id, full_name, role, campus, password_hash,
                  is_active, locked_until, batch
           FROM users
           WHERE zab_id = %s AND campus = %s""",
        (zab_id, campus),
    )
    row = cur.fetchone()

    if row is None:
        return None

    columns = [
        "id",
        "full_name",
        "role",
        "campus",
        "password_hash",
        "is_active",
        "locked_until",
        "batch",
    ]

    return dict(zip(columns, row))


# The students whose FYP result is already uploaded. Edit this file to change the list,
# no database command is needed. Rows with result_uploaded TRUE cannot sign up or log in.
FYP_RESULTS_FILE = Path(__file__).resolve().parent.parent / "fyp_results.csv"

_fyp_cache = {"stamp": None, "ids": set()}


def _read_fyp_ids():
    """ZAB IDs marked TRUE in fyp_results.csv. The file is read again only when it changes."""
    try:
        info = FYP_RESULTS_FILE.stat()
    except OSError:
        if _fyp_cache["stamp"] != "missing":
            print("WARNING: %s not found, nobody is blocked by FYP result" % FYP_RESULTS_FILE)
        _fyp_cache.update(stamp="missing", ids=set())
        return _fyp_cache["ids"]

    stamp = (info.st_mtime_ns, info.st_size)

    if _fyp_cache["stamp"] != stamp:
        ids = set()

        with open(FYP_RESULTS_FILE, newline="", encoding="utf-8-sig") as f:
            lines = [
                line for line in f
                if line.strip() and not line.lstrip().startswith("#")
            ]

        for row in csv.DictReader(lines):
            row = {
                (key or "").strip().lower(): (value or "").strip()
                for key, value in row.items()
            }

            if row.get("result_uploaded", "").lower() in ("true", "t", "yes", "1"):
                ids.add(row.get("zab_id", ""))

        _fyp_cache.update(stamp=stamp, ids=ids)

    return _fyp_cache["ids"]


def has_fyp_result(cur, zab_id):
    """True if this student's FYP result is already uploaded (listed TRUE in fyp_results.csv)."""
    return zab_id in _read_fyp_ids()


def add_wrong_attempt(cur, user_id):
    cur.execute(
        """UPDATE users
           SET failed_login_count = failed_login_count + 1
           WHERE id = %s
           RETURNING failed_login_count""",
        (user_id,),
    )
    return cur.fetchone()[0]


def lock_account(cur, user_id, minutes):
    locked_until = datetime.now(timezone.utc) + timedelta(
        minutes=minutes
    )

    cur.execute(
        """UPDATE users
           SET failed_login_count = 0, locked_until = %s
           WHERE id = %s""",
        (locked_until, user_id),
    )


def reset_wrong_attempts(cur, user_id):
    cur.execute(
        """UPDATE users
           SET failed_login_count = 0,
               locked_until = NULL,
               last_login_at = now()
           WHERE id = %s""",
        (user_id,),
    )


# ------------------------------------------------------------
# Profile
# ------------------------------------------------------------

def get_profile(cur, user_id):
    cur.execute(
        """SELECT bio, domains, languages, skills, tools,
                  is_visible, profile_completed
           FROM student_profiles
           WHERE user_id = %s""",
        (user_id,),
    )

    row = cur.fetchone()

    if row is None:
        return None

    columns = [
        "bio",
        "domains",
        "languages",
        "skills",
        "tools",
        "is_visible",
        "profile_completed",
    ]

    return dict(zip(columns, row))


def save_profile(
    cur,
    user_id,
    bio,
    domains,
    languages,
    skills,
    tools,
    is_visible,
    completed,
):
    cur.execute(
        """INSERT INTO student_profiles
           (user_id, bio, domains, languages, skills, tools,
            is_visible, profile_completed)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
           ON CONFLICT (user_id) DO UPDATE
           SET bio = %s,
               domains = %s,
               languages = %s,
               skills = %s,
               tools = %s,
               is_visible = %s,
               profile_completed = %s""",
        (
            user_id,
            bio,
            domains,
            languages,
            skills,
            tools,
            is_visible,
            completed,
            bio,
            domains,
            languages,
            skills,
            tools,
            is_visible,
            completed,
        ),
    )


def get_options(cur):
    cur.execute(
        """SELECT category, label
           FROM expertise_options
           ORDER BY label"""
    )

    options = {
        "domain": [],
        "language": [],
        "skill": [],
        "tool": [],
    }

    for category, label in cur.fetchall():
        if category in options:
            options[category].append(label)

    return options


def update_full_name(cur, user_id, full_name):
    cur.execute(
        "UPDATE users SET full_name = %s WHERE id = %s",
        (full_name, user_id),
    )


def get_photo_path(cur, user_id):
    cur.execute(
        "SELECT photo_path FROM users WHERE id = %s",
        (user_id,),
    )
    row = cur.fetchone()
    return row[0] if row else None


def save_photo_path(cur, user_id, photo_path):
    cur.execute(
        "UPDATE users SET photo_path = %s WHERE id = %s",
        (photo_path, user_id),
    )


# ------------------------------------------------------------
# Find Partner
# ------------------------------------------------------------

STUDENT_CARD_SQL = """
    SELECT u.id, u.zab_id, u.full_name, u.program, u.batch,
           u.campus, u.photo_path,
           p.bio, p.domains, p.languages, p.skills, p.tools,
           p.is_visible
    FROM users u
    JOIN student_profiles p ON p.user_id = u.id
    WHERE u.role = 'student'
      AND u.is_active
      AND p.is_visible
      AND p.profile_completed
      AND u.id <> %s
"""

STUDENT_CARD_COLUMNS = [
    "id",
    "zab_id",
    "full_name",
    "program",
    "batch",
    "campus",
    "photo_path",
    "bio",
    "domains",
    "languages",
    "skills",
    "tools",
    "is_visible",
]


def student_card(row):
    card = dict(zip(STUDENT_CARD_COLUMNS, row))

    photo_path = card.pop("photo_path")

    card["photo_url"] = (
        "/uploads/photos/" + photo_path
        if photo_path
        else None
    )

    return card


def list_students(cur, my_id):
    cur.execute(
        STUDENT_CARD_SQL + " ORDER BY u.full_name",
        (my_id,),
    )
    return [student_card(row) for row in cur.fetchall()]


def get_student(cur, student_id, my_id):
    cur.execute(
        STUDENT_CARD_SQL + " AND u.id = %s",
        (my_id, student_id),
    )

    row = cur.fetchone()

    return None if row is None else student_card(row)