import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


class Config:
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-helium").strip()
    GEMINI_FALLBACK_MODELS: list[str] = [
        m.strip()
        for m in os.getenv("GEMINI_FALLBACK_MODELS", "gemini-3.5-flash-lite,gemini-4-hydrogen").split(",")
        if m.strip()
    ]
    SECRET_KEY: str = os.getenv("FLASK_SECRET_KEY", "").strip()
    PORT: int = int(os.getenv("PORT", "5000"))
    MAX_UPLOAD_MB: int = int(os.getenv("MAX_UPLOAD_MB", "15"))
    MAX_CONTENT_LENGTH: int = MAX_UPLOAD_MB * 1024 * 1024
    DATABASE_PATH: Path = (BASE_DIR / os.getenv("DATABASE_PATH", "studymate.db")).resolve()
    UPLOAD_DIR: Path = (BASE_DIR / os.getenv("UPLOAD_DIR", "uploads")).resolve()
    CORS_ORIGIN: str = os.getenv("CORS_ORIGIN", "http://localhost:5173").strip()
    SESSION_COOKIE_SECURE: bool = os.getenv("SESSION_COOKIE_SECURE", "false").lower() == "true"

    ALLOWED_TUTOR_STYLES = {
        "clear": "Explain concepts clearly in plain language with definitions and short examples.",
        "detailed": "Give thorough, well-structured academic explanations with formulas, tables, or step-by-step code walkthroughs.",
        "socratic": "Guide the student step by step with concise hints and clarifying questions before revealing full answers.",
        "concise": "Respond concisely with high-signal bullet points focused on exam-ready takeaways.",
    }
