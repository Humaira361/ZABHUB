from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.db import get_connection
from app.security import fail, require_role

router = APIRouter()


@router.get("/me")
def my_group(user=Depends(require_role("student"))):
    
    with get_connection() as conn:
        cur = conn.cursor()
        cur.execute(
            """SELECT g.id, g.group_code, g.status, g.current_fyp_stage
               FROM group_members gm JOIN groups g ON g.id = gm.group_id
               WHERE gm.user_id = %s AND gm.member_role = 'student'
                 AND g.status NOT IN ('dissolved', 'merged')""",
            (user["id"],),
        )
        row = cur.fetchone()
        if row is None:
            return {"group": None}
        group_id, group_code, status, stage = row

        cur.execute(
            """SELECT u.id, u.zab_id, u.full_name, u.email, u.program, u.batch, u.campus,
                      u.photo_path, gm.member_role, gm.joined_at
               FROM group_members gm JOIN users u ON u.id = gm.user_id
               WHERE gm.group_id = %s
               ORDER BY (gm.member_role <> 'student'), gm.joined_at, u.full_name""",
            (group_id,),
        )
        members = []
        for r in cur.fetchall():
            members.append({
                "zab_id": r[1], "full_name": r[2], "email": r[3], "program": r[4],
                "batch": r[5], "campus": r[6],
                "photo_url": "/uploads/photos/" + r[7] if r[7] else None,
                "role": r[8], "is_me": r[0] == user["id"],
            })
    
    has_supervisor = any(m["role"] == "supervisor" for m in members)
    can_delete = (not has_supervisor) and status in ("open", "request_pending")
    return {"group": {"group_code": group_code, "status": status, "stage": stage, "members": members,
                      "can_delete": can_delete}}


@router.delete("/me")
def delete_my_group(user=Depends(require_role("student"))):
   
    with get_connection() as conn:
        cur = conn.cursor()
        group_id = my_group_id(cur, user["id"])
        if group_id is None:
            fail("You are not in a group", 400)

        cur.execute("SELECT status FROM groups WHERE id = %s FOR UPDATE", (group_id,))
        status = cur.fetchone()[0]
        cur.execute(
            "SELECT 1 FROM group_members WHERE group_id = %s AND member_role = 'supervisor'",
            (group_id,),
        )
        has_supervisor = cur.fetchone() is not None
        if has_supervisor or status not in ("open", "request_pending"):
            fail("Your group has a supervisor, so it cannot be deleted now. Please contact the coordinator.", 403)

        cur.execute(
            """INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
               SELECT user_id, 'group_dissolved', 'Group deleted',
                      %s, '/partner-finder', 'group', %s
                 FROM group_members WHERE group_id = %s AND member_role = 'student' AND user_id <> %s""",
            (user["full_name"] + " deleted the group. You can find a new partner.", group_id, group_id, user["id"]),
        )
        cur.execute("DELETE FROM group_members WHERE group_id = %s", (group_id,))
        # a supervisor request that is still waiting is cancelled by the database trigger
        cur.execute("UPDATE groups SET status = 'dissolved' WHERE id = %s", (group_id,))
    return {"deleted": True}


class NewMessage(BaseModel):
    body: str = Field(min_length=1, max_length=1000)


def my_group_id(cur, user_id):
    cur.execute(
        """SELECT g.id FROM group_members gm JOIN groups g ON g.id = gm.group_id
           WHERE gm.user_id = %s AND gm.member_role = 'student'
             AND g.status NOT IN ('dissolved', 'merged')""",
        (user_id,),
    )
    row = cur.fetchone()
    return row[0] if row else None


@router.get("/messages")
def get_messages(after: int = 0, user=Depends(require_role("student"))):
    with get_connection() as conn:
        cur = conn.cursor()
        group_id = my_group_id(cur, user["id"])
        if group_id is None:
            return []
        cur.execute(
            """SELECT * FROM (
                   SELECT m.id, m.kind, m.body, m.created_at, m.sender_id, u.full_name
                   FROM group_messages m LEFT JOIN users u ON u.id = m.sender_id
                   WHERE m.group_id = %s AND m.id > %s
                   ORDER BY m.id DESC LIMIT 100
               ) latest ORDER BY id""",
            (group_id, after),
        )
        return [
            {"id": r[0], "kind": r[1], "body": r[2], "created_at": r[3],
             "sender": r[5], "is_me": r[4] == user["id"]}
            for r in cur.fetchall()
        ]


@router.post("/messages")
def send_message(data: NewMessage, user=Depends(require_role("student"))):
    body = data.body.strip()
    if not body:
        fail("Write a message first")
    with get_connection() as conn:
        cur = conn.cursor()
        group_id = my_group_id(cur, user["id"])
        if group_id is None:
            fail("You are not in a group yet", 400)
        cur.execute(
            "INSERT INTO group_messages (group_id, sender_id, kind, body) VALUES (%s, %s, 'text', %s) RETURNING id",
            (group_id, user["id"], body),
        )
        return {"id": cur.fetchone()[0]}