import sqlite3

from flask import Blueprint, jsonify, request, session

from database.db import get_connection
from utils.security import (
    hash_password,
    is_valid_email,
    login_required,
    verify_password,
)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def _public_user(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "level": row["level"],
        "major": row["major"],
        "dailyGoalMinutes": row["daily_goal_minutes"],
        "tutorStyle": row["tutor_style"],
        "systemInstruction": row["system_instruction"],
    }


@auth_bp.post("/register")
def register():
    body = request.get_json(silent=True) or {}
    name = str(body.get("name", "")).strip()[:80]
    email = str(body.get("email", "")).strip().lower()
    password = str(body.get("password", ""))

    if not name:
        return jsonify({"error": "Name is required."}), 400
    if not is_valid_email(email):
        return jsonify({"error": "Please provide a valid email address."}), 400
    if len(password) < 8:
        return jsonify({"error": "Password must be at least 8 characters long."}), 400

    pw_hash = hash_password(password)
    conn = get_connection()
    try:
        cur = conn.execute(
            "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
            (name, email, pw_hash),
        )
        conn.commit()
        user_id = cur.lastrowid
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        session.clear()
        session["user_id"] = int(user_id)
        session.permanent = True
        return jsonify({"user": _public_user(row)}), 201
    except sqlite3.IntegrityError:
        return jsonify({"error": "An account with this email already exists."}), 409
    finally:
        conn.close()


@auth_bp.post("/login")
def login():
    body = request.get_json(silent=True) or {}
    email = str(body.get("email", "")).strip().lower()
    password = str(body.get("password", ""))

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if row is None or not verify_password(password, row["password_hash"]):
            return jsonify({"error": "Invalid email or password."}), 401
        session.clear()
        session["user_id"] = int(row["id"])
        session.permanent = True
        return jsonify({"user": _public_user(row)})
    finally:
        conn.close()


@auth_bp.post("/logout")
def logout():
    session.clear()
    return jsonify({"ok": True})


@auth_bp.get("/me")
@login_required
def me():
    user_id = int(session["user_id"])
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if row is None:
            session.clear()
            return jsonify({"error": "Account not found."}), 401
        return jsonify({"user": _public_user(row)})
    finally:
        conn.close()
