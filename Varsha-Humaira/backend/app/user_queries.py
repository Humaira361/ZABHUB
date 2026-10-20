# All the SQL of signup and login is here, one small function for each job.
# "cur" is the database cursor, the route gives it to us.

from datetime import datetime, timedelta, timezone


def campus_exists(cur, campus):
    cur.execute("SELECT 1 FROM campuses WHERE name = %s", (campus,))
    return cur.fetchone() is not None


def find_in_staff_list(cur, zab_id):
    # row of the coordinator's staff list, or None if the ZAB ID is not there
    cur.execute(
        "SELECT role, program, campus, email, is_registered FROM valid_zab_ids WHERE zab_id = %s",
        (zab_id,),
    )
    row = cur.fetchone()
    if row is None:
        return None
    return dict(zip(["role", "program", "campus", "email", "is_registered"], row))


def insert_user(cur, zab_id, email, full_name, campus, program, batch, password_hash, role):
    cur.execute(
        """INSERT INTO users
           (zab_id, email, full_name, campus, program, batch, password_hash, role)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
           RETURNING id""",
        (zab_id, email, full_name, campus, program, batch, password_hash, role),
    )
    return cur.fetchone()[0]


def insert_empty_profile(cur, user_id):
    cur.execute("INSERT INTO student_profiles (user_id) VALUES (%s)", (user_id,))


def find_user_for_login(cur, zab_id, campus):
    cur.execute(
        """SELECT id, full_name, role, campus, password_hash, is_active, locked_until
           FROM users WHERE zab_id = %s AND campus = %s""",
        (zab_id, campus),
    )
    row = cur.fetchone()
    if row is None:
        return None
    columns = ["id", "full_name", "role", "campus", "password_hash", "is_active", "locked_until"]
    return dict(zip(columns, row))


def add_wrong_attempt(cur, user_id):
    # the database adds 1 by itself, so two requests at the same moment cannot both read the old number
    cur.execute(
        "UPDATE users SET failed_login_count = failed_login_count + 1 WHERE id = %s RETURNING failed_login_count",
        (user_id,),
    )
    return cur.fetchone()[0]


def lock_account(cur, user_id, minutes):
    locked_until = datetime.now(timezone.utc) + timedelta(minutes=minutes)
    cur.execute(
        "UPDATE users SET failed_login_count = 0, locked_until = %s WHERE id = %s",
        (locked_until, user_id),
    )


def reset_wrong_attempts(cur, user_id):
    cur.execute(
        "UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = now() WHERE id = %s",
        (user_id,),
    )

# ---------------------------------------------------------------- profile

def get_profile(cur, user_id):
    cur.execute(
        "SELECT bio, domains, skills, tools, is_visible, profile_completed FROM student_profiles WHERE user_id = %s",
        (user_id,),
    )
    row = cur.fetchone()
    if row is None:
        return None
    return dict(zip(["bio", "domains", "skills", "tools", "is_visible", "profile_completed"], row))


def save_profile(cur, user_id, bio, domains, skills, tools, is_visible, completed):
    # insert the profile row, or update it if it already exists
    cur.execute(
        """INSERT INTO student_profiles (user_id, bio, domains, skills, tools, is_visible, profile_completed)
           VALUES (%s, %s, %s, %s, %s, %s, %s)
           ON CONFLICT (user_id) DO UPDATE
           SET bio = %s, domains = %s, skills = %s, tools = %s, is_visible = %s, profile_completed = %s""",
        (user_id, bio, domains, skills, tools, is_visible, completed,
         bio, domains, skills, tools, is_visible, completed),
    )


def get_options(cur):
    # the dropdown choices of the profile form, grouped as {"domain": [...], "skill": [...], "tool": [...]}
    cur.execute("SELECT category, label FROM expertise_options ORDER BY label")
    options = {"domain": [], "skill": [], "tool": []}
    for category, label in cur.fetchall():
        options[category].append(label)
    return options


def update_full_name(cur, user_id, full_name):
    cur.execute("UPDATE users SET full_name = %s WHERE id = %s", (full_name, user_id))


def get_photo_path(cur, user_id):
    cur.execute("SELECT photo_path FROM users WHERE id = %s", (user_id,))
    return cur.fetchone()[0]


def save_photo_path(cur, user_id, photo_path):
    # photo_path = None removes the photo
    cur.execute("UPDATE users SET photo_path = %s WHERE id = %s", (photo_path, user_id))