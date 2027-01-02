import secrets

from flask import Flask, jsonify
from flask_cors import CORS

from config import Config
from database.db import init_db
from routes.auth import auth_bp
from routes.chat import chat_bp
from routes.pdf import pdf_bp
from routes.planner import planner_bp
from routes.study_tools import study_tools_bp


def create_app() -> Flask:
    app = Flask(__name__)
    app.config["SECRET_KEY"] = Config.SECRET_KEY or secrets.token_hex(32)
    app.config["MAX_CONTENT_LENGTH"] = Config.MAX_CONTENT_LENGTH
    app.config["SESSION_COOKIE_HTTPONLY"] = True
    app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
    app.config["SESSION_COOKIE_SECURE"] = Config.SESSION_COOKIE_SECURE

    CORS(
        app,
        origins=[Config.CORS_ORIGIN],
        supports_credentials=True,
    )

    Config.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    init_db()

    app.register_blueprint(auth_bp)
    app.register_blueprint(chat_bp)
    app.register_blueprint(pdf_bp)
    app.register_blueprint(study_tools_bp)
    app.register_blueprint(planner_bp)

    @app.get("/api/health")
    def health():
        return jsonify(
            {
                "status": "ok",
                "backend": "flask-sqlite",
                "geminiConfigured": bool(Config.GEMINI_API_KEY),
                "model": Config.GEMINI_MODEL,
            }
        )

    @app.errorhandler(413)
    def file_too_large(_err):
        return jsonify({"error": f"File exceeds {Config.MAX_UPLOAD_MB} MB limit."}), 413

    @app.errorhandler(404)
    def not_found(_err):
        return jsonify({"error": "Endpoint not found."}), 404

    @app.errorhandler(500)
    def internal_error(_err):
        return jsonify({"error": "Unexpected server error."}), 500

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=Config.PORT, debug=False)
