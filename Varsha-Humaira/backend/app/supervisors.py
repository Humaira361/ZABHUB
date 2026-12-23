import csv
from pathlib import Path

import psycopg
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.db import get_connection
from app.group import my_group_id
from app.security import fail, require_role

router = APIRouter()

ADVISORS_FILE = Path(__file__).resolve().parent.parent / "advisors.csv"


def _number(text, default=0):
    try:
        return int(str(text).strip())
    except ValueError:
        return default


def check_free_slots(cur, supervisor_ids):
    # advisors.csv holds the slots, so the database functions cannot check this
    try:
        with open(ADVISORS_FILE, newline="", encoding="utf-8-sig") as f:
            rows = [{(k or "").strip().lower(): (v or "").strip() for k, v in r.items()}
                    for r in csv.DictReader(f)]
    except OSError:
        return
    full_emails = {r.get("email", "").lower() for r in rows
                   if r.get("email") and _number(r.get("slots_filled")) >= _number(r.get("slots_total"), 8)}
    for supervisor_id in supervisor_ids:
        cur.execute("SELECT lower(email) FROM users WHERE id = %s", (supervisor_id,))
        row = cur.fetchone()
        if row and row[0] in full_emails:
            fail("Slots are closed")


class IdeaForm(BaseModel):
    idea1_title: str = Field(default="", max_length=255)
    idea1_description: str = Field(default="", max_length=2000)
    idea2_title: str = Field(default="", max_length=255)
    idea2_description: str = Field(default="", max_length=2000)
    supervisor_ids: list[int] = Field(min_length=1, max_length=3)   # in order of choice, 1 to 3


@router.get("/directory")
def advisor_directory(user=Depends(require_role("student"))):
   
    try:
        with open(ADVISORS_FILE, newline="", encoding="utf-8-sig") as f:
            rows = list(csv.DictReader(f))
    except OSError:
        return []

    with get_connection() as conn:
        cur = conn.cursor()
        cur.execute(
            "SELECT lower(email), id FROM users WHERE role IN ('supervisor', 'coordinator') AND is_active"
        )
        signed_up = dict(cur.fetchall())

    advisors = []
    for r in rows:
        r = {(k or "").strip().lower(): (v or "").strip() for k, v in r.items()}
        if not r.get("full_name"):
            continue
        total = _number(r.get("slots_total"), 8)
        filled = _number(r.get("slots_filled"))
        advisors.append({
            "full_name": r["full_name"],
            "email": r.get("email", ""),
            "designation": r.get("designation", ""),
            "specialization": r.get("specialization", ""),
            "office_room": r.get("office_room", ""),
            "qualification": r.get("qualification", ""),
            "slots_total": total,
            "slots_filled": filled,
            "slots_available": max(total - filled, 0),
            "supervisor_id": signed_up.get(r.get("email", "").lower()),
        })
    advisors.sort(key=lambda a: a["full_name"].lower())
    return advisors


@router.get("")
def list_supervisors(user=Depends(require_role("student"))):
    with get_connection() as conn:
        cur = conn.cursor()
        cur.execute(
            """SELECT u.id, u.full_name, u.email, u.program, u.campus, u.role,
                      (SELECT count(*) FROM group_members gm JOIN groups g ON g.id = gm.group_id
                        WHERE gm.user_id = u.id AND gm.member_role = 'supervisor'
                          AND g.status NOT IN ('dissolved', 'merged')) AS groups_count
               FROM users u
               WHERE u.role IN ('supervisor', 'coordinator') AND u.is_active
               ORDER BY u.full_name"""
        )
        columns = ["id", "full_name", "email", "program", "campus", "role", "groups_count"]
        return [dict(zip(columns, row)) for row in cur.fetchall()]


@router.get("/request")
def my_request(user=Depends(require_role("student"))):

    with get_connection() as conn:
        cur = conn.cursor()
        group_id = my_group_id(cur, user["id"])
        if group_id is None:
            return {"group": False}

        cur.execute("SELECT status FROM groups WHERE id = %s", (group_id,))
        group_status = cur.fetchone()[0]
        cur.execute("SELECT count(*) FROM group_members WHERE group_id = %s AND member_role = 'student'", (group_id,))
        students = cur.fetchone()[0]

        cur.execute(
            """SELECT request_id, attempt_number, status, idea_1_title, idea_2_title, sent_at, expires_at,
                      idea_1_description, idea_2_description
               FROM supervisor_requests WHERE group_id = %s AND status <> 'CANCELLED'
               ORDER BY sent_at DESC LIMIT 1""",
            (group_id,),
        )
        row = cur.fetchone()
        request = None
        if row:
            cur.execute(
                """SELECT p.preference_order, u.full_name, p.status, p.supervisor_id
                   FROM supervisor_request_preferences p JOIN users u ON u.id = p.supervisor_id
                   WHERE p.request_id = %s ORDER BY p.preference_order""",
                (row[0],),
            )
            request = {
                "attempt": row[1], "status": row[2], "idea1": row[3], "idea2": row[4],
                "sent_at": row[5], "expires_at": row[6],
                "idea1_description": row[7], "idea2_description": row[8],
                "supervisors": [{"order": r[0], "name": r[1], "status": r[2], "supervisor_id": r[3]}
                                for r in cur.fetchall()],
            }

        cur.execute(
            """SELECT u.full_name FROM group_members gm JOIN users u ON u.id = gm.user_id
               WHERE gm.group_id = %s AND gm.member_role = 'supervisor'""",
            (group_id,),
        )
        sup = cur.fetchone()

    return {
        "group": True,
        "group_status": group_status,
        "students": students,
        "can_send": group_status == "open" and students in (2, 4),

        "can_add": bool(request and request["status"] == "PENDING" and len(request["supervisors"]) < 3),
        "supervisor_name": sup[0] if sup else None,
        "request": request,
    }


@router.post("/request")
def send_request(data: IdeaForm, user=Depends(require_role("student"))):
    if len(set(data.supervisor_ids)) != len(data.supervisor_ids):
        fail("You chose the same supervisor twice")
    # REQ-SR-03: both ideas need a title and a description (spaces alone do not count)
    title1 = data.idea1_title.strip()
    desc1 = data.idea1_description.strip()
    title2 = data.idea2_title.strip()
    desc2 = data.idea2_description.strip()
    if not all([title1, desc1, title2, desc2]):
        fail("Write both ideas (title and description) first, then send the request.")

    try:
        with get_connection() as conn:
            cur = conn.cursor()
            group_id = my_group_id(cur, user["id"])
            if group_id is None:
                fail("You are not in a group yet")

            check_free_slots(cur, data.supervisor_ids)
            cur.execute(
                "SELECT send_supervisor_request(%s, %s, %s, %s, %s::varchar, %s::text, %s::bigint[])",
                (group_id, user["id"], title1, desc1,
                 title2, desc2, data.supervisor_ids),
            )
            request_id = cur.fetchone()[0]
    except psycopg.errors.RaiseException as e:
        fail(e.diag.message_primary or "Request failed")
    except psycopg.errors.ForeignKeyViolation:
        fail("One of the chosen supervisors was not found")
    return {"request_id": request_id}


class AddAdvisor(BaseModel):
    supervisor_id: int


@router.post("/request/add")
def add_advisor_to_request(data: AddAdvisor, user=Depends(require_role("student"))):

    try:
        with get_connection() as conn:
            cur = conn.cursor()
            group_id = my_group_id(cur, user["id"])
            if group_id is None:
                fail("You are not in a group yet")
            check_free_slots(cur, [data.supervisor_id])
            cur.execute("SELECT add_supervisor_to_request(%s, %s, %s)", (group_id, user["id"], data.supervisor_id))
            request_id = cur.fetchone()[0]
            
    except psycopg.errors.RaiseException as e:
        fail(e.diag.message_primary or "Request failed")
    except psycopg.errors.ForeignKeyViolation:
        fail("This advisor was not found")
    return {"request_id": request_id}