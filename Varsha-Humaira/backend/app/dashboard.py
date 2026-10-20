from fastapi import APIRouter, Depends

from app.dashboard_queries import (count_unread_notifications, get_group_card, get_latest_notifications,
                                   get_request_counts, get_upcoming_deadlines)
from app.db import get_connection
from app.security import get_current_user
from app.user_queries import get_profile

router = APIRouter()

CARD_ITEMS = 5      # how many notifications / deadlines the dashboard shows


@router.get("")
def dashboard(user=Depends(get_current_user)):
    with get_connection() as conn:
        cur = conn.cursor()

        # every role has the notification bell
        result = {
            "user": {"full_name": user["full_name"], "role": user["role"], "campus": user["campus"]},
            "notifications": {
                "unread": count_unread_notifications(cur, user["id"]),
                "latest": get_latest_notifications(cur, user["id"], CARD_ITEMS),
            },
        }

        # the other cards are for students (supervisor and coordinator dashboards come later)
        if user["role"] == "student":
            profile = get_profile(cur, user["id"])
            result["profile_completed"] = profile is not None and profile["profile_completed"]
            result["group"] = get_group_card(cur, user["id"])
            result["requests"] = get_request_counts(cur, user["id"])
            result["deadlines"] = get_upcoming_deadlines(cur, user["batch"], user["campus"], CARD_ITEMS)

    return result