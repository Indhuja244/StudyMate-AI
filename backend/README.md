# StudyMate AI — Standalone Python Flask + SQLite Backend

This folder contains a self-contained **Flask + SQLite + PyMuPDF + Google GenAI** backend you can run locally or deploy separately. It does not affect the live Node/Express server (`server.ts`) powering the preview app.

## Structure

- `app.py` — Flask app factory, CORS, secure session cookies, error handlers, `/api/health`
- `config.py` — Environment configuration and single source of truth for `GEMINI_MODEL`
- `database/db.py` — SQLite schema (`users`, `conversations`, `messages`, `uploaded_documents`, `quiz_results`, `study_tasks`)
- `utils/security.py` — `scrypt` password hashing, `login_required` guard, filename/PDF/date validation
- `services/pdf_service.py` — PyMuPDF (`fitz`) page text extraction, overlapping chunking, TF-IDF retrieval
- `services/gemini_service.py` — Official `google-genai` client calls for chat, PDF Q&A, quizzes, notes, and timetables
- `routes/` — Modular Blueprints (`auth.py`, `chat.py`, `pdf.py`, `study_tools.py`, `planner.py`)

## Local Setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
```

Edit `.env` and set:
- `GEMINI_API_KEY` — your Google Gemini API key
- `FLASK_SECRET_KEY` — a long random string for session signing
- `CORS_ORIGIN` — your frontend origin (default `http://localhost:5173`)

Run the server:

```bash
python app.py
```

The API will listen on `http://127.0.0.1:5000` (health check: `GET /api/health`).
