from app.otp import *
from app.db import get_connection

send_otp_email("t@szabist.pk", "123456")
with get_connection() as conn:
    cur = conn.cursor()
    e = "t@szabist.pk"
    save_pending(cur, e, hash_otp(e, "123456"), {"a": 1})
    print(find_pending(cur, e))
    new_code_for_pending(cur, e, "zz")
    print(find_pending(cur, e)["otp_hash"])
    add_wrong_try(cur, e)
    print(find_pending(cur, e)["wrong_tries"])
    delete_pending(cur, e)
    print(find_pending(cur, e))