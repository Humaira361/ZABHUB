import re

from app.security import fail

ROLES = ("student", "supervisor", "coordinator")
PROGRAMS = ("BSCS", "BSSE")
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def check_password(password, confirm_password):
    if password != confirm_password:
        fail("Passwords do not match")
    if not 8 <= len(password.encode()) <= 72:
        fail("Password must be 8 to 72 characters long")
    if not (re.search(r"[A-Za-z]", password) and re.search(r"[0-9]", password)):
        fail("Password must contain at least one letter and one number")


def check_student_fields(data, zab_id, email):
    if not re.fullmatch(r"[0-9]{7}", zab_id):
        fail("A student ZAB ID is 7 digits (e.g. 2312420)")
    if not data.batch:
        fail("Batch is required for students")
    if not email.startswith(data.program.lower()):
        fail("Program must match your e-mail (bscs... or bsse...)")
    batch = data.batch.strip()
    if not (batch.isdigit() and len(batch) == 4):
        fail("Batch must be a 4-digit year, for example 2023")


def check_signup_form(data, zab_id, email, full_name):
    # checks what the user typed, stops at the first mistake
    if not zab_id:
        fail("ZAB ID is required")
    if not 2 <= len(full_name) <= 120:
        fail("Full name must be 2 to 120 characters long")
    if not EMAIL_PATTERN.match(email):
        fail("Please enter a valid e-mail address")
    if data.role not in ROLES:
        fail("Role must be student, supervisor or coordinator")
    if data.program not in PROGRAMS:
        fail("Program must be BSCS or BSSE")
    check_password(data.password, data.confirm_password)
    if data.role == "student":
        check_student_fields(data, zab_id, email)


 # ---------------------------------------------------------------- profile

def clean_list(items):
    # trims every item, drops empty ones and repeats (Python and python count as the same)
    result = []
    seen = []
    for item in items:
        item = " ".join(item.split())
        if item and item.lower() not in seen:
            seen.append(item.lower())
            result.append(item)
    return result


def check_list(items, name, max_items):
    if len(items) > max_items:
        fail(f"You can choose at most {max_items} {name}")
    for item in items:
        if len(item) > 80:
            fail(f"Each item in {name} must be 80 characters or less")


def check_profile_form(data):
    # gives back the cleaned (bio, domains, skills, tools), stops at the first mistake
    bio = " ".join(data.bio.split())
    if len(bio) > 160:
        fail("Bio must be 160 characters or less")

    domains = clean_list(data.domains)
    skills = clean_list(data.skills)
    tools = clean_list(data.tools)
    check_list(domains, "domains", 3)
    check_list(skills, "skills", 10)
    check_list(tools, "tools", 10)
    return bio, domains, skills, tools

MAX_PHOTO_BYTES = 2 * 1024 * 1024    # 2 MB


def check_full_name(full_name):
    # gives back the name without extra spaces
    full_name = " ".join(full_name.split())
    if not 2 <= len(full_name) <= 120:
        fail("Full name must be 2 to 120 characters long")
    return full_name


def check_photo(photo_bytes):
    # gives back ".jpg" or ".png". We look at the real first bytes of the file,
    # because the name or the type the browser sends can be faked
    if len(photo_bytes) == 0:
        fail("The file is empty")
    if len(photo_bytes) > MAX_PHOTO_BYTES:
        fail("The photo must be 2 MB or smaller")
    if photo_bytes[:3] == b"\xff\xd8\xff":
        return ".jpg"
    if photo_bytes[:8] == b"\x89PNG\r\n\x1a\n":
        return ".png"
    fail("Only JPG or PNG photos are allowed")