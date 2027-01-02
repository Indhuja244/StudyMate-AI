import json
import uuid

from flask import Blueprint, jsonify, request, session

from config import Config
from database.db import get_connection
from services.gemini_service import generate_tutor_reply, map_gemini_error
from utils.security import login_required

chat_bp = Blueprint("chat", __name__, url_prefix="/api")


@chat_bp.post("/chat")
def chat():
    body = request.get_json(silent=True) or {}
    raw_messages = body.get("messages")
    if not isinstance(raw_messages, list) or not raw_messages:
        return jsonify({"error": "Messages array is required."}), 400

    messages: list[dict[str, str]] = []
    for m in raw_messages[-24:]:
        if not isinstance(m, dict):
            continue
        role = m.get("role")
        content = str(m.get("content", "")).strip()
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content[:8000]})

    if not messages:
        return jsonify({"error": "No valid messages provided."}), 400

    tutor_style = str(body.get("tutorStyle", "clear"))
    if tutor_style not in Config.ALLOWED_TUTOR_STYLES:
        tutor_style = "clear"
    system_instruction = str(body.get("systemInstruction", ""))[:2000]

    try:
        result = generate_tutor_reply(messages, tutor_style, system_instruction)
        return jsonify(result)
    except Exception as exc:
        status, message = map_gemini_error(exc)
        return jsonify({"error": message}), status


@chat_bp.get("/conversations")
@login_required
def list_conversations():
    user_id = int(session["user_id"])
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT c.id, c.title, c.subject, c.updated_at,
                   COUNT(m.id) AS message_count
            FROM conversations c
            LEFT JOIN messages m ON m.conversation_id = c.id
            WHERE c.user_id = ?
            GROUP BY c.id
            ORDER BY c.updated_at DESC
            LIMIT 50
            """,
            (user_id,),
        ).fetchall()
        return jsonify(
            {
                "conversations": [
                    {
                        "id": r["id"],
                        "title": r["title"],
                        "subject": r["subject"],
                        "updatedAt": r["updated_at"],
                        "messageCount": r["message_count"],
                    }
                    for r in rows
                ]
            }
        )
    finally:
        conn.close()


@chat_bp.post("/conversations")
@login_required
def create_conversation():
    user_id = int(session["user_id"])
    body = request.get_json(silent=True) or {}
    title = str(body.get("title", "Study Session")).strip()[:120] or "Study Session"
    subject = str(body.get("subject", "General Study")).strip()[:60] or "General Study"
    conv_id = f"conv-{uuid.uuid4().hex[:12]}"

    conn = get_connection()
    try:
        conn.execute(
            "INSERT INTO conversations (id, user_id, title, subject) VALUES (?, ?, ?, ?)",
            (conv_id, user_id, title, subject),
        )
        conn.commit()
        return jsonify({"id": conv_id, "title": title, "subject": subject}), 201
    finally:
        conn.close()


@chat_bp.patch("/conversations/<conv_id>")
@login_required
def rename_conversation(conv_id: str):
    user_id = int(session["user_id"])
    body = request.get_json(silent=True) or {}
    title = str(body.get("title", "")).strip()[:120]
    if not title:
        return jsonify({"error": "Title cannot be empty."}), 400

    conn = get_connection()
    try:
        cur = conn.execute(
            "UPDATE conversations SET title = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?",
            (title, conv_id, user_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            return jsonify({"error": "Conversation not found."}), 404
        return jsonify({"id": conv_id, "title": title})
    finally:
        conn.close()


@chat_bp.delete("/conversations/<conv_id>")
@login_required
def delete_conversation(conv_id: str):
    user_id = int(session["user_id"])
    conn = get_connection()
    try:
        cur = conn.execute(
            "DELETE FROM conversations WHERE id = ? AND user_id = ?",
            (conv_id, user_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            return jsonify({"error": "Conversation not found."}), 404
        return jsonify({"ok": True})
    finally:
        conn.close()


@chat_bp.get("/conversations/<conv_id>/messages")
@login_required
def list_messages(conv_id: str):
    user_id = int(session["user_id"])
    conn = get_connection()
    try:
        owner = conn.execute(
            "SELECT id FROM conversations WHERE id = ? AND user_id = ?",
            (conv_id, user_id),
        ).fetchone()
        if owner is None:
            return jsonify({"error": "Conversation not found."}), 404
        rows = conn.execute(
            """
            SELECT id, role, content, source_note, follow_ups_json, created_at
            FROM messages
            WHERE conversation_id = ? AND user_id = ?
            ORDER BY created_at ASC
            """,
            (conv_id, user_id),
        ).fetchall()
        return jsonify(
            {
                "messages": [
                    {
                        "id": r["id"],
                        "role": r["role"],
                        "content": r["content"],
                        "sourceNote": r["source_note"],
                        "followUps": json.loads(r["follow_ups_json"] or "[]"),
                        "timestamp": r["created_at"],
                    }
                    for r in rows
                ]
            }
        )
    finally:
        conn.close()


@chat_bp.post("/conversations/<conv_id>/messages")
@login_required
def add_message(conv_id: str):
    user_id = int(session["user_id"])
    body = request.get_json(silent=True) or {}
    role = str(body.get("role", ""))
    content = str(body.get("content", "")).strip()[:20000]
    if role not in ("user", "assistant") or not content:
        return jsonify({"error": "Valid role and content are required."}), 400

    msg_id = f"m-{uuid.uuid4().hex[:12]}"
    source_note = str(body.get("sourceNote", "")).strip()[:80] or None
    follow_ups = body.get("followUps")
    follow_ups_json = json.dumps(follow_ups[:5]) if isinstance(follow_ups, list) else "[]"

    conn = get_connection()
    try:
        owner = conn.execute(
            "SELECT id FROM conversations WHERE id = ? AND user_id = ?",
            (conv_id, user_id),
        ).fetchone()
        if owner is None:
            return jsonify({"error": "Conversation not found."}), 404
        conn.execute(
            """
            INSERT INTO messages (id, conversation_id, user_id, role, content, source_note, follow_ups_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (msg_id, conv_id, user_id, role, content, source_note, follow_ups_json),
        )
        conn.execute(
            "UPDATE conversations SET updated_at = datetime('now') WHERE id = ? AND user_id = ?",
            (conv_id, user_id),
        )
        conn.commit()
        return jsonify({"id": msg_id}), 201
    finally:
        conn.close()
