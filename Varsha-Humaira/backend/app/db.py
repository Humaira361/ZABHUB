import os
import psycopg
from dotenv import load_dotenv

load_dotenv()


def get_connection():
    # connect_timeout: give up after 5 seconds instead of hanging for minutes
    return psycopg.connect(os.getenv("DATABASE_URL"), connect_timeout=5)