import re
from functools import wraps
from typing import Callable

from flask import jsonify, session
from werkzeug.security import check_password_hash, generate_password_hash

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
SAFE_NAME_RE = re.compile(r"[^a-zA-Z0-9._ -]+")


def hash_password(password: str) -> str:
    return generate_password_hash(password, method="scrypt")


def verify_password(password: str, password_hash: str) -> bool:
    return check_password_hash(password_hash, password)


def sanitize_filename(raw_name: str) -> str:
    base = raw_name.replace("\\", "/").split("/")[-1]
    cleaned = SAFE_NAME_RE.sub("_", base).strip(" ._")
    if not cleaned:
        return "document.pdf"
    if not cleaned.lower().endswith(".pdf"):
        cleaned = f"{cleaned}.pdf"
    return cleaned[:160]


def is_valid_pdf_bytes(data: bytes) -> bool:
    return len(data) >= 5 and b"%PDF-" in data[:1024]


def is_valid_date(value: str) -> bool:
    return bool(DATE_RE.match(value))


def is_valid_email(value: str) -> bool:
    return len(value) <= 180 and bool(EMAIL_RE.match(value))


def login_required(fn: Callable):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user_id = session.get("user_id")
        if not isinstance(user_id, int):
            return jsonify({"error": "Authentication required."}), 401
        return fn(*args, **kwargs)

    return wrapper
