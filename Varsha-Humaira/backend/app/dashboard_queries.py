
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


def get_incoming_requests(cur, user_id):
    # waiting partner requests sent TO this student (he can accept or decline them)
    cur.execute(
        """SELECT r.id, u.full_name, u.zab_id, u.program, u.batch, u.campus, r.message, r.created_at
           FROM partner_requests r JOIN users u ON u.id = r.from_user_id
           WHERE r.to_user_id = %s AND r.status = 'pending' AND r.group_id IS NULL
           ORDER BY r.created_at DESC""",
        (user_id,),
    )
    columns = ["id", "full_name", "zab_id", "program", "batch", "campus", "message", "created_at"]
    return [dict(zip(columns, row)) for row in cur.fetchall()]


def get_sent_requests(cur, user_id):
    # waiting partner requests this student sent (he can cancel them)
    cur.execute(
        """SELECT r.id, u.full_name, u.zab_id, u.program, u.batch, u.campus, r.created_at
           FROM partner_requests r JOIN users u ON u.id = r.to_user_id
           WHERE r.from_user_id = %s AND r.status = 'pending' AND r.group_id IS NULL
           ORDER BY r.created_at DESC""",
        (user_id,),
    )
    columns = ["id", "full_name", "zab_id", "program", "batch", "campus", "created_at"]
    return [dict(zip(columns, row)) for row in cur.fetchall()]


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


ANSWERED_REQUEST_NOTE = """
    AND NOT (n.type = 'partner_request_received' AND NOT EXISTS (
        SELECT 1 FROM partner_requests r WHERE r.id = n.entity_id AND r.status = 'pending'))"""


def count_unread_notifications(cur, user_id):
    cur.execute(
        "SELECT count(*) FROM notifications n WHERE n.user_id = %s AND NOT n.is_read" + ANSWERED_REQUEST_NOTE,
        (user_id,),
    )
    return cur.fetchone()[0]


def get_latest_notifications(cur, user_id, how_many):
    cur.execute(
        """SELECT n.id, n.title, n.message, n.link, n.is_read, n.created_at FROM notifications n
           WHERE n.user_id = %s""" + ANSWERED_REQUEST_NOTE + """
           ORDER BY n.created_at DESC LIMIT %s""",
        (user_id, how_many),
    )
    columns = ["id", "title", "message", "link", "is_read", "created_at"]
    return [dict(zip(columns, row)) for row in cur.fetchall()]