import json
import uuid

from flask import Blueprint, jsonify, request, session

from database.db import get_connection
from services.gemini_service import generate_notes, generate_quiz, map_gemini_error
from services.pdf_service import retrieve_relevant_chunks
from utils.security import login_required

study_tools_bp = Blueprint("study_tools", __name__, url_prefix="/api")
ALLOWED_DIFFICULTIES = {"Easy", "Medium", "Hard"}


def _load_doc_excerpts(user_id: int | None, doc_id: str, query: str):
    if not doc_id or user_id is None:
        return None
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT chunks_json FROM uploaded_documents WHERE id = ? AND user_id = ?",
            (doc_id, user_id),
        ).fetchone()
        if row is None:
            return None
        chunks = json.loads(row["chunks_json"] or "[]")
        return retrieve_relevant_chunks(chunks, query, top_k=6)["chunks"]
    finally:
        conn.close()


ALLOWED_FORMATS = {"mcq", "true_false", "multi_select"}


@study_tools_bp.post("/quiz/generate")
def quiz_generate():
    body = request.get_json(silent=True) or {}
    topic = str(body.get("topic", "")).strip()[:200]
    subtopic = str(body.get("subtopic", "")).strip()[:120] or None
    subject = str(body.get("subject", "General Study")).strip()[:80]
    difficulty = str(body.get("difficulty", "Medium"))
    if difficulty not in ALLOWED_DIFFICULTIES:
        difficulty = "Medium"
    quiz_format = str(body.get("format", "mcq"))
    if quiz_format not in ALLOWED_FORMATS:
        quiz_format = "mcq"
    language = str(body.get("language", "English")).strip()[:40] or "English"
    try:
        count = int(body.get("count", 5))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid question count."}), 400
    if count < 1 or count > 15:
        return jsonify({"error": "Question count must be between 1 and 15."}), 400

    doc_id = str(body.get("documentId", "")).strip()
    if not topic and not doc_id:
        return jsonify({"error": "Provide a topic or select an uploaded PDF."}), 400

    user_id = session.get("user_id")
    excerpts = _load_doc_excerpts(user_id if isinstance(user_id, int) else None, doc_id, topic or subject)
    if doc_id and (not excerpts or len(excerpts) == 0):
        return jsonify({"error": "Selected PDF has insufficient readable content for a quiz."}), 422

    try:
        questions = generate_quiz(
            topic or "Uploaded PDF",
            subject,
            difficulty,
            count,
            excerpts,
            subtopic=subtopic,
            quiz_format=quiz_format,
            language=language,
        )
        return jsonify(
            {
                "topic": topic or "Uploaded PDF",
                "subject": subject,
                "subtopic": subtopic,
                "difficulty": difficulty,
                "format": quiz_format,
                "language": language,
                "questions": questions,
            }
        )
    except Exception as exc:
        status, message = map_gemini_error(exc)
        return jsonify({"error": message}), status


@study_tools_bp.get("/quiz/results")
@login_required
def list_quiz_results():
    user_id = int(session["user_id"])
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT id, topic, subject, difficulty, score, total,
                   format, language, questions_json, user_answers_json, created_at
            FROM quiz_results
            WHERE user_id = ?
            ORDER BY created_at DESC
            LIMIT 50
            """,
            (user_id,),
        ).fetchall()
        return jsonify(
            {
                "results": [
                    {
                        "id": r["id"],
                        "topic": r["topic"],
                        "subject": r["subject"],
                        "difficulty": r["difficulty"],
                        "score": r["score"],
                        "total": r["total"],
                        "format": r["format"] or "mcq",
                        "language": r["language"] or "English",
                        "questions": json.loads(r["questions_json"] or "[]"),
                        "userAnswers": json.loads(r["user_answers_json"] or "{}"),
                        "createdAt": r["created_at"],
                    }
                    for r in rows
                ]
            }
        )
    finally:
        conn.close()


@study_tools_bp.post("/quiz/results")
@login_required
def save_quiz_result():
    user_id = int(session["user_id"])
    body = request.get_json(silent=True) or {}
    topic = str(body.get("topic", "Practice Quiz")).strip()[:200]
    subject = str(body.get("subject", "General")).strip()[:80]
    difficulty = str(body.get("difficulty", "Medium"))
    if difficulty not in ALLOWED_DIFFICULTIES:
        difficulty = "Medium"
    quiz_format = str(body.get("format", "mcq"))
    if quiz_format not in ALLOWED_FORMATS:
        quiz_format = "mcq"
    language = str(body.get("language", "English")).strip()[:40] or "English"
    try:
        total = min(50, max(1, int(body.get("total", 1))))
        score = min(total, max(0, int(body.get("score", 0))))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid score or total."}), 400

    questions_json = json.dumps(body.get("questions", [])[:20])
    user_answers_json = json.dumps(body.get("userAnswers", {}))
    res_id = f"quiz-{uuid.uuid4().hex[:12]}"
    conn = get_connection()
    try:
        conn.execute(
            """
            INSERT INTO quiz_results
                (id, user_id, topic, subject, difficulty, score, total,
                 format, language, questions_json, user_answers_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                res_id, user_id, topic, subject, difficulty, score, total,
                quiz_format, language, questions_json, user_answers_json,
            ),
        )
        conn.commit()
        return jsonify({"id": res_id}), 201
    finally:
        conn.close()


@study_tools_bp.post("/notes/generate")
def notes_generate():
    body = request.get_json(silent=True) or {}
    topic = str(body.get("topic", "")).strip()[:200]
    subject = str(body.get("subject", "General Study")).strip()[:80]
    doc_id = str(body.get("documentId", "")).strip()
    if not topic and not doc_id:
        return jsonify({"error": "Provide a topic or select an uploaded PDF."}), 400

    user_id = session.get("user_id")
    excerpts = _load_doc_excerpts(user_id if isinstance(user_id, int) else None, doc_id, topic or subject)

    try:
        note = generate_notes(topic or "Uploaded PDF", subject, excerpts)
        return jsonify({"note": note})
    except Exception as exc:
        status, message = map_gemini_error(exc)
        return jsonify({"error": message}), status
