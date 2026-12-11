from fastapi import APIRouter, Depends

from app.dashboard_queries import (ANSWERED_REQUEST_NOTE, count_unread_notifications, get_group_card, get_incoming_requests,
                                   get_latest_notifications,
                                   get_request_counts, get_sent_requests, get_upcoming_deadlines)
from app.db import get_connection
from app.security import get_current_user
from app.user_queries import get_profile

router = APIRouter()

CARD_ITEMS = 5     


@router.get("")
def dashboard(user=Depends(get_current_user)):
    with get_connection() as conn:
        cur = conn.cursor()

        result = {
            "user": {"full_name": user["full_name"], "role": user["role"], "campus": user["campus"]},
            "notifications": {
                "unread": count_unread_notifications(cur, user["id"]),
                "latest": get_latest_notifications(cur, user["id"], CARD_ITEMS),
            },
        }

        if user["role"] == "student":
            profile = get_profile(cur, user["id"])
            result["profile_completed"] = profile is not None and profile["profile_completed"]
            result["group"] = get_group_card(cur, user["id"])
            result["requests"] = get_request_counts(cur, user["id"])
            result["incoming_requests"] = get_incoming_requests(cur, user["id"])
            result["sent_requests"] = get_sent_requests(cur, user["id"])
            result["deadlines"] = get_upcoming_deadlines(cur, user["batch"], user["campus"], CARD_ITEMS)

    return result


@router.post("/notifications/{notification_id}/read")
def mark_notification_read(notification_id: int, user=Depends(get_current_user)):
    
    with get_connection() as conn:
        cur = conn.cursor()
        cur.execute(
            "UPDATE notifications SET is_read = TRUE WHERE id = %s AND user_id = %s",
            (notification_id, user["id"]),
        )
        cur.execute(
            "SELECT count(*) FROM notifications n WHERE n.user_id = %s AND NOT n.is_read" + ANSWERED_REQUEST_NOTE,
            (user["id"],),
        )
        return {"unread": cur.fetchone()[0]}