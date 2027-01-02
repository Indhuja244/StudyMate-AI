from __future__ import annotations

import re
from datetime import date, timedelta
from typing import Any

WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
MONTH_NAMES = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]
DAY_NAME_TO_PY_WEEKDAY = {
    "mon": 0, "monday": 0,
    "tue": 1, "tues": 1, "tuesday": 1,
    "wed": 2, "wednesday": 2,
    "thu": 3, "thur": 3, "thurs": 3, "thursday": 3,
    "fri": 4, "friday": 4,
    "sat": 5, "saturday": 5,
    "sun": 6, "sunday": 6,
}

PRIORITY_WEIGHT = {"High": 1.5, "Medium": 1.0, "Low": 0.7}
DIFFICULTY_WEIGHT = {"Hard": 1.5, "Medium": 1.15, "Easy": 0.85}
BASE_SESSIONS_BY_DIFFICULTY = {"Hard": 3, "Medium": 2, "Easy": 1}


class TimetableValidationError(ValueError):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.status_code = status_code


def parse_iso_date(value: str) -> date | None:
    raw = (value or "").strip()
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", raw):
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError:
        return None


def parse_time_to_minutes(time_str: str) -> int | None:
    trimmed = (time_str or "").strip()
    m24 = re.match(r"^(\d{1,2}):(\d{2})$", trimmed)
    if m24:
        h, m = int(m24.group(1)), int(m24.group(2))
        if 0 <= h <= 23 and 0 <= m <= 59:
            return h * 60 + m
        return None
    m12 = re.match(r"^(\d{1,2}):(\d{2})\s*(AM|PM)$", trimmed, re.IGNORECASE)
    if m12:
        h, m = int(m12.group(1)), int(m12.group(2))
        mer = m12.group(3).upper()
        if h < 1 or h > 12 or m < 0 or m > 59:
            return None
        if mer == "AM" and h == 12:
            h = 0
        elif mer == "PM" and h != 12:
            h += 12
        return h * 60 + m
    return None


def format_minutes_24h(total_minutes: int) -> str:
    clamped = total_minutes % 1440
    return f"{clamped // 60:02d}:{clamped % 60:02d}"


def format_minutes_12h(total_minutes: int) -> str:
    clamped = total_minutes % 1440
    h24 = clamped // 60
    m = clamped % 60
    suffix = "PM" if h24 >= 12 else "AM"
    h12 = 12 if h24 % 12 == 0 else h24 % 12
    return f"{h12:02d}:{m:02d} {suffix}"


def _format_day_label(dt: date) -> str:
    return f"{WEEKDAY_NAMES[dt.weekday()]}, {MONTH_NAMES[dt.month - 1]} {dt.day}"


def _extract_time_range(slot: dict[str, Any]) -> tuple[int, int] | None:
    st = slot.get("startTime")
    et = slot.get("endTime")
    if st and et:
        s = parse_time_to_minutes(str(st))
        e = parse_time_to_minutes(str(et))
        if s is not None and e is not None and e > s:
            return s, e

    raw_slot = str(slot.get("scheduledSlot") or "")
    parts = re.split(r"\s*[-–]\s*", raw_slot)
    if len(parts) == 2:
        s = parse_time_to_minutes(parts[0])
        e = parse_time_to_minutes(parts[1])
        if s is not None and e is not None and e > s:
            return s, e

    single = parse_time_to_minutes(raw_slot)
    if single is not None:
        dur = max(5, min(600, int(slot.get("durationMinutes") or 45)))
        return single, min(1440, single + dur)
    return None


def validate_no_overlap(
    candidate: dict[str, Any],
    existing: list[dict[str, Any]],
    exclude_id: str | None = None,
) -> dict[str, Any]:
    cand_range = _extract_time_range(candidate)
    if cand_range is None:
        return {
            "valid": False,
            "message": "Provide a valid time slot (e.g., 09:00 AM - 09:45 AM or 09:00).",
        }
    cand_key = str(candidate.get("date") or candidate.get("scheduledDay") or "").strip().lower()
    if not cand_key:
        return {"valid": False, "message": "Specify a date or day for the session."}

    for other in existing:
        if exclude_id and str(other.get("id") or "") == exclude_id:
            continue
        other_key = str(other.get("date") or other.get("scheduledDay") or "").strip().lower()
        if other_key != cand_key:
            continue
        other_range = _extract_time_range(other)
        if other_range is None:
            continue
        if cand_range[0] < other_range[1] and cand_range[1] > other_range[0]:
            label = other.get("topic") or other.get("subject") or "another session"
            return {
                "valid": False,
                "conflict": other,
                "message": (
                    f'Time conflict with "{label}" '
                    f"({format_minutes_12h(other_range[0])} - {format_minutes_12h(other_range[1])}) "
                    f"on {other.get('scheduledDay') or other.get('date')}."
                ),
            }
    return {"valid": True}


def build_study_timetable(
    subjects: list[dict[str, Any]],
    available_days: list[str],
    daily_minutes: int,
    start_time: str,
    end_time: str,
    break_minutes: int,
    session_length: int,
    student_name: str | None = None,
    today_override: date | None = None,
) -> dict[str, Any]:
    today_dt = today_override or date.today()
    if not subjects:
        raise TimetableValidationError("Add at least one subject to generate a timetable.")
    if len(subjects) > 12:
        raise TimetableValidationError("Include at most 12 subjects per timetable.")

    day_indices = sorted(
        {
            DAY_NAME_TO_PY_WEEKDAY[d.strip().lower()]
            for d in available_days
            if isinstance(d, str) and d.strip().lower() in DAY_NAME_TO_PY_WEEKDAY
        }
    )
    if not day_indices:
        raise TimetableValidationError("Select at least one available study day.")

    start_mins = parse_time_to_minutes(start_time)
    end_mins = parse_time_to_minutes(end_time)
    if start_mins is None or end_mins is None:
        raise TimetableValidationError("Start and end times must be valid (HH:MM).")
    if end_mins <= start_mins:
        raise TimetableValidationError("Preferred study end time must be after start time.")

    window_minutes = end_mins - start_mins
    if daily_minutes <= 0 or daily_minutes > 720:
        raise TimetableValidationError("Daily study time must be between 1 and 720 minutes.")
    if session_length < 20 or session_length > 120:
        raise TimetableValidationError("Session length must be between 20 and 120 minutes.")
    if break_minutes < 0 or break_minutes > 60:
        raise TimetableValidationError("Break duration must be between 0 and 60 minutes.")
    if session_length > window_minutes:
        raise TimetableValidationError(
            f"Daily window ({window_minutes} min) is shorter than one session ({session_length} min)."
        )
    if break_minutes >= window_minutes:
        raise TimetableValidationError("Break duration must be shorter than your daily study window.")

    warnings: list[str] = []
    effective_daily_cap = min(daily_minutes, window_minutes)
    if daily_minutes > window_minutes:
        warnings.append(
            f"Daily study time was capped from {daily_minutes} min to {window_minutes} min "
            f"to fit inside {format_minutes_12h(start_mins)} – {format_minutes_12h(end_mins)}."
        )

    normalized: list[dict[str, Any]] = []
    total_pending = 0
    total_completed = 0
    for idx, raw in enumerate(subjects):
        subj_name = str(raw.get("subject") or "").strip()[:80]
        if not subj_name:
            raise TimetableValidationError(f"Subject #{idx + 1} cannot be empty.")
        exam_str = str(raw.get("examDate") or "").strip()
        exam_dt = parse_iso_date(exam_str)
        if exam_dt is None:
            raise TimetableValidationError(
                f'Exam date for "{subj_name}" is invalid. Use YYYY-MM-DD.'
            )
        days_left = (exam_dt - today_dt).days
        if days_left < 0:
            raise TimetableValidationError(
                f'Exam date for "{subj_name}" ({exam_str}) is in the past.'
            )

        prio = raw.get("priority", "Medium")
        if prio not in PRIORITY_WEIGHT:
            prio = "Medium"
        diff = raw.get("difficulty", "Medium")
        if diff not in DIFFICULTY_WEIGHT:
            diff = "Medium"

        raw_topics = raw.get("topics") or []
        if isinstance(raw_topics, str):
            raw_topics = [t.strip() for t in re.split(r"[\n,;]+", raw_topics) if t.strip()]
        raw_completed = raw.get("completedTopics") or []
        if isinstance(raw_completed, str):
            raw_completed = [t.strip() for t in re.split(r"[\n,;]+", raw_completed) if t.strip()]

        completed_set = {str(t).strip().lower() for t in raw_completed if str(t).strip()}
        seen_t: set[str] = set()
        unique_topics: list[str] = []
        for t in raw_topics:
            ts = str(t).strip()[:140]
            if ts and ts.lower() not in seen_t:
                seen_t.add(ts.lower())
                unique_topics.append(ts)

        completed_topics = [t for t in unique_topics if t.lower() in completed_set]
        pending_topics = [t for t in unique_topics if t.lower() not in completed_set]
        total_completed += len(completed_topics)
        total_pending += len(pending_topics)

        all_completed = bool(unique_topics) and not pending_topics
        if all_completed:
            warnings.append(
                f'All topics for "{subj_name}" are completed — added one light revision session.'
            )

        normalized.append(
            {
                "subject": subj_name,
                "exam_dt": exam_dt,
                "examDate": exam_str,
                "daysLeft": days_left,
                "priority": prio,
                "difficulty": diff,
                "pendingTopics": pending_topics,
                "allCompleted": all_completed,
                "order": idx,
            }
        )

    horizon = min(28, max(1, max(s["daysLeft"] for s in normalized) + 1))
    available_dates = [
        today_dt + timedelta(days=offset)
        for offset in range(horizon)
        if (today_dt + timedelta(days=offset)).weekday() in day_indices
    ]
    if not available_dates:
        raise TimetableValidationError(
            "None of your selected study days occur before your exam dates."
        )

    work_queue: list[dict[str, Any]] = []
    for subj in normalized:
        urgency = 1 / max(1, min(subj["daysLeft"] + 1, 21))
        base_score = (
            PRIORITY_WEIGHT[subj["priority"]]
            * DIFFICULTY_WEIGHT[subj["difficulty"]]
            * (1 + urgency * 8)
        )
        if subj["allCompleted"]:
            work_queue.append(
                {
                    "subject": subj["subject"],
                    "topic": f"Quick revision: {subj['subject']}",
                    "examDate": subj["examDate"],
                    "priority": subj["priority"],
                    "difficulty": subj["difficulty"],
                    "activityType": "Revision",
                    "score": base_score * 0.8,
                    "order": subj["order"],
                }
            )
        elif subj["pendingTopics"]:
            for topic in subj["pendingTopics"]:
                work_queue.append(
                    {
                        "subject": subj["subject"],
                        "topic": topic,
                        "examDate": subj["examDate"],
                        "priority": subj["priority"],
                        "difficulty": subj["difficulty"],
                        "activityType": "Study",
                        "score": base_score * 1.15,
                        "order": subj["order"],
                    }
                )
            work_queue.append(
                {
                    "subject": subj["subject"],
                    "topic": f"Practice problems: {', '.join(subj['pendingTopics'][:2])}",
                    "examDate": subj["examDate"],
                    "priority": subj["priority"],
                    "difficulty": subj["difficulty"],
                    "activityType": "Practice",
                    "score": base_score * 0.95,
                    "order": subj["order"],
                }
            )
            work_queue.append(
                {
                    "subject": subj["subject"],
                    "topic": f"Exam revision: {subj['subject']}",
                    "examDate": subj["examDate"],
                    "priority": subj["priority"],
                    "difficulty": subj["difficulty"],
                    "activityType": "Revision",
                    "score": base_score * 0.85,
                    "order": subj["order"],
                }
            )
        else:
            count = BASE_SESSIONS_BY_DIFFICULTY[subj["difficulty"]]
            for i in range(1, count + 1):
                work_queue.append(
                    {
                        "subject": subj["subject"],
                        "topic": "Core concepts review" if count == 1 else f"Core concepts — Part {i}",
                        "examDate": subj["examDate"],
                        "priority": subj["priority"],
                        "difficulty": subj["difficulty"],
                        "activityType": "Study",
                        "score": base_score * (1.1 - i * 0.05),
                        "order": subj["order"],
                    }
                )
            if subj["difficulty"] == "Hard" or subj["priority"] == "High":
                work_queue.append(
                    {
                        "subject": subj["subject"],
                        "topic": "Problem-solving & practice",
                        "examDate": subj["examDate"],
                        "priority": subj["priority"],
                        "difficulty": subj["difficulty"],
                        "activityType": "Practice",
                        "score": base_score * 0.92,
                        "order": subj["order"],
                    }
                )
            work_queue.append(
                {
                    "subject": subj["subject"],
                    "topic": "Pre-exam revision summary",
                    "examDate": subj["examDate"],
                    "priority": subj["priority"],
                    "difficulty": subj["difficulty"],
                    "activityType": "Revision",
                    "score": base_score * 0.82,
                    "order": subj["order"],
                }
            )

    work_queue.sort(key=lambda x: (x["examDate"], -x["score"], x["order"]))

    remaining = list(work_queue)
    sessions: list[dict[str, Any]] = []
    study_days_used = 0

    for dt in available_dates:
        if not remaining:
            break
        date_iso = dt.isoformat()
        cursor = start_mins
        used_mins = 0
        last_subject = ""
        consecutive = 0
        placed_today = 0

        while used_mins < effective_daily_cap and cursor < end_mins:
            max_fit = min(end_mins - cursor, effective_daily_cap - used_mins)
            if max_fit < 20:
                break
            block_dur = session_length if max_fit >= session_length else max_fit

            eligible = [
                (idx, item)
                for idx, item in enumerate(remaining)
                if item["examDate"] >= date_iso
            ]
            if not eligible:
                break

            chosen_idx, chosen_item = eligible[0]
            if last_subject and consecutive >= 1 and len(eligible) > 1:
                alt = next((e for e in eligible if e[1]["subject"] != last_subject), None)
                if alt is not None:
                    top_days_left = (date.fromisoformat(chosen_item["examDate"]) - dt).days
                    if top_days_left >= 1:
                        chosen_idx, chosen_item = alt

            picked = remaining.pop(chosen_idx)
            s_start = cursor
            s_end = s_start + block_dur
            sessions.append(
                {
                    "subject": picked["subject"],
                    "topic": picked["topic"],
                    "examDate": picked["examDate"],
                    "date": date_iso,
                    "scheduledDay": _format_day_label(dt),
                    "startTime": format_minutes_24h(s_start),
                    "endTime": format_minutes_24h(s_end),
                    "scheduledSlot": f"{format_minutes_12h(s_start)} - {format_minutes_12h(s_end)}",
                    "durationMinutes": block_dur,
                    "priority": picked["priority"],
                    "difficulty": picked["difficulty"],
                    "activityType": picked["activityType"],
                }
            )
            used_mins += block_dur
            placed_today += 1
            if picked["subject"] == last_subject:
                consecutive += 1
            else:
                last_subject = picked["subject"]
                consecutive = 1
            rest_bonus = 5 if placed_today >= 2 and break_minutes > 0 else 0
            cursor = s_end + break_minutes + rest_bonus

        if placed_today > 0:
            study_days_used += 1

    insufficient_time = len(remaining) > 0
    if insufficient_time:
        missed = ", ".join(dict.fromkeys(r["subject"] for r in remaining))
        warnings.append(
            f"Insufficient available study time: {len(remaining)} session(s) ({missed}) "
            "could not fit before the exam dates."
        )

    total_minutes = sum(s["durationMinutes"] for s in sessions)
    nearest = min(normalized, key=lambda x: x["daysLeft"])
    recommendations = [
        f'Prioritize "{nearest["subject"]}" first — exam in {nearest["daysLeft"]} day(s).'
        if nearest["daysLeft"] > 0
        else f'Prioritize "{nearest["subject"]}" first — exam is today.'
    ]
    if any(s["difficulty"] == "Hard" for s in normalized):
        hard_list = ", ".join(s["subject"] for s in normalized if s["difficulty"] == "Hard")
        recommendations.append(
            f"Use active recall and timed practice sets for {hard_list}."
        )
    recommendations.append(
        f"Take screen-free {break_minutes}-minute breaks between sessions."
        if break_minutes >= 10
        else "Consider adding a 10-minute break between sessions to prevent fatigue."
    )

    return {
        "studentName": student_name or None,
        "sessions": sessions,
        "tasks": sessions,
        "warnings": warnings,
        "recommendations": recommendations,
        "insufficientTime": insufficient_time,
        "stats": {
            "totalSessions": len(sessions),
            "totalMinutes": total_minutes,
            "studyDaysUsed": study_days_used,
            "pendingTopicsCount": total_pending,
            "completedTopicsCount": total_completed,
            "insufficientTime": insufficient_time,
            "requiredMinutesEstimate": len(work_queue) * session_length,
            "availableMinutesTotal": len(available_dates) * effective_daily_cap,
        },
    }
