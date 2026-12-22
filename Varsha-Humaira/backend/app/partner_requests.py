import psycopg
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.db import get_connection
from app.security import fail, require_role

router = APIRouter()

MAX_PENDING = 3     


class NewRequest(BaseModel):
    to_zab_id: str = Field(min_length=1, max_length=20)
    message: str = Field(default="", max_length=300)


def db_message(error):
    return error.diag.message_primary or "Request failed"


@router.post("")
def send_request(data: NewRequest, user=Depends(require_role("student"))):
    try:
        with get_connection() as conn:
            cur = conn.cursor()
            cur.execute(
                "SELECT count(*) FROM partner_requests WHERE from_user_id = %s AND status = 'pending'",
                (user["id"],),
            )
            waiting = cur.fetchone()
            if waiting and waiting[0] >= MAX_PENDING:
                fail(f"You can have at most {MAX_PENDING} requests waiting at the same time. Wait for an answer or cancel one first.", 400)
            cur.execute(
                "SELECT id FROM users WHERE zab_id = %s AND role = 'student' AND is_active",
                (data.to_zab_id.strip(),),
            )
            row = cur.fetchone()
            if row is None:
                fail("Student not found", 404)
            cur.execute(
                """INSERT INTO partner_requests (from_user_id, to_user_id, message)
                   VALUES (%s, %s, %s) RETURNING id""",
                (user["id"], row[0], data.message.strip() or None),
            )
            created = cur.fetchone()
            request_id = created[0] if created else None
    except psycopg.errors.UniqueViolation:
        fail("A request between you two is already waiting. Check your dashboard.", 409)
    except psycopg.errors.CheckViolation:
        fail("You cannot send a request to yourself", 400)
    except psycopg.errors.RaiseException as e:
        fail(db_message(e), 400)
    return {"id": request_id, "status": "pending"}


@router.get("/sent")
def sent_requests(user=Depends(require_role("student"))):
    with get_connection() as conn:
        cur = conn.cursor()
        cur.execute(
            """SELECT r.id, u.zab_id FROM partner_requests r JOIN users u ON u.id = r.to_user_id
               WHERE r.from_user_id = %s AND r.status = 'pending' AND r.group_id IS NULL""",
            (user["id"],),
        )
        # the request id is needed so the sender can cancel it from Find Partner
        return [{"id": row[0], "zab_id": row[1]} for row in cur.fetchall()]


@router.get("/status")
def request_status(user=Depends(require_role("student"))):
    with get_connection() as conn:
        cur = conn.cursor()
        cur.execute(
            """SELECT g.status FROM group_members gm JOIN groups g ON g.id = gm.group_id
               WHERE gm.user_id = %s AND gm.member_role = 'student'
                 AND g.status NOT IN ('dissolved', 'merged')""",
            (user["id"],),
        )
        group = cur.fetchone()
        cur.execute(
            """SELECT u.zab_id FROM partner_requests r JOIN users u ON u.id = r.to_user_id
               WHERE r.from_user_id = %s AND r.status = 'pending' AND r.group_id IS NULL""",
            (user["id"],),
        )
        sent = [row[0] for row in cur.fetchall()]
    return {"in_group": group is not None, "group_status": group[0] if group else None,
            "limit": MAX_PENDING, "sent": sent}


@router.post("/{request_id}/accept")
def accept_request(request_id: int, user=Depends(require_role("student"))):
    try:
        with get_connection() as conn:
            cur = conn.cursor()
            cur.execute("SELECT accept_partner_request(%s, %s)", (request_id, user["id"]))
            accepted = cur.fetchone()
            group_id = accepted[0] if accepted else None
            cur.execute("SELECT group_code FROM groups WHERE id = %s", (group_id,))
            code = cur.fetchone()
    except psycopg.errors.RaiseException as e:
        fail(db_message(e), 400)
    return {"status": "accepted", "group_code": code[0] if code else None}


@router.post("/{request_id}/decline")
def decline_request(request_id: int, user=Depends(require_role("student"))):
    with get_connection() as conn:
        cur = conn.cursor()
        cur.execute(
            """UPDATE partner_requests SET status = 'declined', responded_at = now()
               WHERE id = %s AND to_user_id = %s AND status = 'pending'""",
            (request_id, user["id"]),
        )
        if cur.rowcount == 0:
            fail("Request not found or no longer waiting", 404)
    return {"status": "declined"}


@router.post("/{request_id}/cancel")
def cancel_request(request_id: int, user=Depends(require_role("student"))):
    # only the sender can take back a request that nobody answered yet (no notification is sent)
    with get_connection() as conn:
        cur = conn.cursor()
        cur.execute(
            """UPDATE partner_requests SET status = 'cancelled', responded_at = now()
               WHERE id = %s AND from_user_id = %s AND status = 'pending'""",
            (request_id, user["id"]),
        )
        if cur.rowcount == 0:
            fail("Request not found or already answered", 404)
    return {"status": "cancelled"}
