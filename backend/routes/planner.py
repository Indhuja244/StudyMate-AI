import uuid

from flask import Blueprint, jsonify, request, session

from database.db import get_connection
from services.scheduler import (
    TimetableValidationError,
    build_study_timetable,
    validate_no_overlap,
)
from utils.security import is_valid_date, login_required

planner_bp = Blueprint("planner", __name__, url_prefix="/api/planner")
ALLOWED_PRIORITIES = {"High", "Medium", "Low"}
ALLOWED_ACTIVITIES = {"Study", "Revision", "Practice", "Buffer"}
ALLOWED_DIFFICULTIES = {"Easy", "Medium", "Hard"}
DEFAULT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


@planner_bp.post("/generate")
def generate():
    body = request.get_json(silent=True) or {}
    subjects = body.get("subjects") or body.get("entries") or []
    if not isinstance(subjects, list) or not subjects:
        return jsonify({"error": "Add at least one subject and exam date."}), 400

    available_days = body.get("availableDays") or DEFAULT_DAYS
    if not isinstance(available_days, list):
        available_days = DEFAULT_DAYS

    try:
        if "dailyMinutes" in body:
            daily_minutes = int(body.get("dailyMinutes", 120))
        elif "dailyHours" in body:
            daily_minutes = int(float(body.get("dailyHours", 2)) * 60)
        else:
            daily_minutes = 120
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid daily study time."}), 400

    try:
        session_length = int(body.get("sessionLength", body.get("sessionMinutes", 45)))
        break_minutes = int(body.get("breakMinutes", 10))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid session length or break duration."}), 400

    start_time = str(body.get("startTime", "")).strip()
    end_time = str(body.get("endTime", "")).strip()
    if not start_time or not end_time:
        pref = str(body.get("preference", "balanced"))
        if pref == "morning":
            start_time, end_time = start_time or "08:00", end_time or "12:00"
        elif pref == "afternoon":
            start_time, end_time = start_time or "13:00", end_time or "18:00"
        elif pref == "evening":
            start_time, end_time = start_time or "17:00", end_time or "22:00"
        else:
            start_time, end_time = start_time or "09:00", end_time or "20:00"

    student_name = str(body.get("studentName", "")).strip()[:80] or None

    try:
        result = build_study_timetable(
            subjects=subjects,
            available_days=[str(d) for d in available_days],
            daily_minutes=daily_minutes,
            start_time=start_time,
            end_time=end_time,
            break_minutes=break_minutes,
            session_length=session_length,
            student_name=student_name,
        )
        return jsonify(result)
    except TimetableValidationError as exc:
        return jsonify({"error": str(exc)}), exc.status_code


@planner_bp.post("/validate")
def validate_slot():
    body = request.get_json(silent=True) or {}
    candidate = body.get("candidate")
    existing = body.get("existing") or []
    exclude_id = body.get("excludeId")
    if not isinstance(candidate, dict):
        return jsonify({"valid": False, "message": "Candidate session is required."}), 400
    result = validate_no_overlap(candidate, existing if isinstance(existing, list) else [], exclude_id)
    return jsonify(result), (200 if result["valid"] else 409)


def _fetch_user_tasks(conn, user_id: int) -> list[dict]:
    rows = conn.execute(
        """
        SELECT id, subject, topic, exam_date, duration_minutes, priority,
               scheduled_day, scheduled_slot, completed,
               session_date, start_time, end_time, activity_type, difficulty
        FROM study_tasks
        WHERE user_id = ?
        ORDER BY created_at DESC
        """,
        (user_id,),
    ).fetchall()
    return [
        {
            "id": r["id"],
            "subject": r["subject"],
            "topic": r["topic"],
            "examDate": r["exam_date"],
            "durationMinutes": r["duration_minutes"],
            "priority": r["priority"],
            "scheduledDay": r["scheduled_day"],
            "scheduledSlot": r["scheduled_slot"],
            "completed": bool(r["completed"]),
            "date": r["session_date"] or None,
            "startTime": r["start_time"] or None,
            "endTime": r["end_time"] or None,
            "activityType": r["activity_type"] or "Study",
            "difficulty": r["difficulty"] or "Medium",
        }
        for r in rows
    ]


@planner_bp.get("/tasks")
@login_required
def list_tasks():
    user_id = int(session["user_id"])
    conn = get_connection()
    try:
        return jsonify({"tasks": _fetch_user_tasks(conn, user_id)})
    finally:
        conn.close()


@planner_bp.post("/tasks")
@login_required
def create_task():
    user_id = int(session["user_id"])
    body = request.get_json(silent=True) or {}
    subject = str(body.get("subject", "General")).strip()[:80] or "General"
    topic = str(body.get("topic", "")).strip()[:200]
    exam_date = str(body.get("examDate", "")).strip()
    priority = str(body.get("priority", "Medium"))
    if priority not in ALLOWED_PRIORITIES:
        priority = "Medium"
    activity_type = str(body.get("activityType", "Study"))
    if activity_type not in ALLOWED_ACTIVITIES:
        activity_type = "Study"
    difficulty = str(body.get("difficulty", "Medium"))
    if difficulty not in ALLOWED_DIFFICULTIES:
        difficulty = "Medium"

    if not topic:
        return jsonify({"error": "Topic is required."}), 400
    if not is_valid_date(exam_date):
        return jsonify({"error": "Exam date must use YYYY-MM-DD format."}), 400
    try:
        duration = min(600, max(5, int(body.get("durationMinutes", 45))))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid duration."}), 400

    scheduled_day = str(body.get("scheduledDay", "Today")).strip()[:40] or "Today"
    scheduled_slot = str(body.get("scheduledSlot", "05:00 PM")).strip()[:40] or "05:00 PM"
    session_date = str(body.get("date", "")).strip()[:10]
    start_time = str(body.get("startTime", "")).strip()[:8]
    end_time = str(body.get("endTime", "")).strip()[:8]
    task_id = f"task-{uuid.uuid4().hex[:12]}"

    conn = get_connection()
    try:
        if body.get("checkOverlap", False):
            existing = _fetch_user_tasks(conn, user_id)
            conflict = validate_no_overlap(
                {
                    "date": session_date,
                    "scheduledDay": scheduled_day,
                    "startTime": start_time,
                    "endTime": end_time,
                    "scheduledSlot": scheduled_slot,
                    "durationMinutes": duration,
                },
                existing,
            )
            if not conflict["valid"]:
                return jsonify({"error": conflict["message"]}), 409

        conn.execute(
            """
            INSERT INTO study_tasks
                (id, user_id, subject, topic, exam_date, duration_minutes, priority,
                 scheduled_day, scheduled_slot, session_date, start_time, end_time,
                 activity_type, difficulty)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                task_id, user_id, subject, topic, exam_date, duration, priority,
                scheduled_day, scheduled_slot, session_date, start_time, end_time,
                activity_type, difficulty,
            ),
        )
        conn.commit()
        return jsonify({"id": task_id}), 201
    finally:
        conn.close()


@planner_bp.patch("/tasks/<task_id>")
@login_required
def update_task(task_id: str):
    user_id = int(session["user_id"])
    body = request.get_json(silent=True) or {}
    conn = get_connection()
    try:
        existing_tasks = _fetch_user_tasks(conn, user_id)
        current = next((t for t in existing_tasks if t["id"] == task_id), None)
        if current is None:
            return jsonify({"error": "Task not found."}), 404

        updates: list[str] = []
        params: list = []

        if "subject" in body:
            updates.append("subject = ?")
            params.append(str(body["subject"]).strip()[:80] or "General")
        if "topic" in body:
            topic = str(body["topic"]).strip()[:200]
            if not topic:
                return jsonify({"error": "Topic cannot be empty."}), 400
            updates.append("topic = ?")
            params.append(topic)
        if "examDate" in body:
            exam_date = str(body["examDate"]).strip()
            if not is_valid_date(exam_date):
                return jsonify({"error": "Exam date must use YYYY-MM-DD format."}), 400
            updates.append("exam_date = ?")
            params.append(exam_date)
        if "durationMinutes" in body:
            try:
                duration = min(600, max(5, int(body["durationMinutes"])))
            except (TypeError, ValueError):
                return jsonify({"error": "Invalid duration."}), 400
            updates.append("duration_minutes = ?")
            params.append(duration)
        if "priority" in body and body["priority"] in ALLOWED_PRIORITIES:
            updates.append("priority = ?")
            params.append(body["priority"])
        if "activityType" in body and body["activityType"] in ALLOWED_ACTIVITIES:
            updates.append("activity_type = ?")
            params.append(body["activityType"])
        if "difficulty" in body and body["difficulty"] in ALLOWED_DIFFICULTIES:
            updates.append("difficulty = ?")
            params.append(body["difficulty"])
        if "scheduledDay" in body:
            updates.append("scheduled_day = ?")
            params.append(str(body["scheduledDay"]).strip()[:40] or "Today")
        if "scheduledSlot" in body:
            updates.append("scheduled_slot = ?")
            params.append(str(body["scheduledSlot"]).strip()[:40] or "05:00 PM")
        if "date" in body:
            updates.append("session_date = ?")
            params.append(str(body["date"] or "").strip()[:10])
        if "startTime" in body:
            updates.append("start_time = ?")
            params.append(str(body["startTime"] or "").strip()[:8])
        if "endTime" in body:
            updates.append("end_time = ?")
            params.append(str(body["endTime"] or "").strip()[:8])
        if "completed" in body:
            updates.append("completed = ?")
            params.append(1 if body["completed"] else 0)

        if not updates:
            return jsonify({"error": "No valid fields to update."}), 400

        if any(k in body for k in ("scheduledDay", "scheduledSlot", "date", "startTime", "endTime", "durationMinutes")):
            candidate = {
                "date": body.get("date", current.get("date") or ""),
                "scheduledDay": body.get("scheduledDay", current["scheduledDay"]),
                "startTime": body.get("startTime", current.get("startTime") or ""),
                "endTime": body.get("endTime", current.get("endTime") or ""),
                "scheduledSlot": body.get("scheduledSlot", current["scheduledSlot"]),
                "durationMinutes": int(body.get("durationMinutes", current["durationMinutes"])),
            }
            conflict = validate_no_overlap(candidate, existing_tasks, exclude_id=task_id)
            if not conflict["valid"]:
                return jsonify({"error": conflict["message"]}), 409

        updates.append("updated_at = datetime('now')")
        params.extend([task_id, user_id])
        conn.execute(
            f"UPDATE study_tasks SET {', '.join(updates)} WHERE id = ? AND user_id = ?",
            tuple(params),
        )
        conn.commit()
        return jsonify({"ok": True})
    finally:
        conn.close()


@planner_bp.delete("/tasks/<task_id>")
@login_required
def delete_task(task_id: str):
    user_id = int(session["user_id"])
    conn = get_connection()
    try:
        cur = conn.execute(
            "DELETE FROM study_tasks WHERE id = ? AND user_id = ?",
            (task_id, user_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            return jsonify({"error": "Task not found."}), 404
        return jsonify({"ok": True})
    finally:
        conn.close()
