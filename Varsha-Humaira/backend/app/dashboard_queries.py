# The SQL of the dashboard cards. "cur" is the database cursor, the route gives it to us.


def get_group_card(cur, user_id):
    # the group of this student, or None if he is not in a group yet
    # (the internal group id is never sent, students see only the group number)
    cur.execute(
        """SELECT o.group_code, o.status, o.student_count, o.supervisor_name
           FROM group_members gm
           JOIN v_group_overview o ON o.group_id = gm.group_id
           WHERE gm.user_id = %s AND gm.member_role = 'student'
             AND o.status NOT IN ('dissolved', 'merged')""",
        (user_id,),
    )
    row = cur.fetchone()
    if row is None:
        return None
    return dict(zip(["group_code", "status", "student_count", "supervisor_name"], row))


def get_request_counts(cur, user_id):
    # partner requests waiting for him (incoming) and requests he sent that nobody answered yet (sent)
    cur.execute("SELECT incoming, sent FROM v_request_counts WHERE user_id = %s", (user_id,))
    row = cur.fetchone()
    if row is None:
        return {"incoming": 0, "sent": 0}
    return {"incoming": row[0], "sent": row[1]}


def get_upcoming_deadlines(cur, batch, campus, how_many):
    # a deadline with no batch (or no campus) is for everybody
    cur.execute(
        """SELECT id, title, due_at FROM deadlines
           WHERE due_at >= now()
             AND (audience_batch IS NULL OR audience_batch = %s)
             AND (audience_campus IS NULL OR audience_campus = %s)
           ORDER BY due_at LIMIT %s""",
        (batch, campus, how_many),
    )
    return [dict(zip(["id", "title", "due_at"], row)) for row in cur.fetchall()]


def count_unread_notifications(cur, user_id):
    cur.execute("SELECT count(*) FROM notifications WHERE user_id = %s AND NOT is_read", (user_id,))
    return cur.fetchone()[0]


def get_latest_notifications(cur, user_id, how_many):
    cur.execute(
        """SELECT id, title, message, link, is_read, created_at FROM notifications
           WHERE user_id = %s ORDER BY created_at DESC LIMIT %s""",
        (user_id, how_many),
    )
    columns = ["id", "title", "message", "link", "is_read", "created_at"]
    return [dict(zip(columns, row)) for row in cur.fetchall()]