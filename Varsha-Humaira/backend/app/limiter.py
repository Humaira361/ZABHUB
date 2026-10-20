from slowapi import Limiter
from slowapi.util import get_remote_address

# One limiter for the whole app. It counts requests per IP address.
# (If the app is ever put behind a proxy, the proxy's IP must be replaced by the real one.)
limiter = Limiter(key_func=get_remote_address)