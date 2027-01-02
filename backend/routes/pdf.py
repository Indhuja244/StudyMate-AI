import json
import re
import uuid

from flask import Blueprint, jsonify, request, session

from config import Config
from database.db import get_connection
from services.gemini_service import (
    generate_pdf_answer,
    generate_pdf_summary,
    map_gemini_error,
)
from services.pdf_service import (
    PdfExtractionError,
    chunk_pages,
    compute_sha256,
    extract_pdf_pages_structured,
    ocr_pdf_pages_if_available,
    retrieve_relevant_chunks,
)
from utils.security import is_valid_pdf_bytes, login_required, sanitize_filename

pdf_bp = Blueprint("pdf", __name__, url_prefix="/api/pdf")
DOC_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{1,80}$")
PDF_MIME_TYPES = {
    "application/pdf",
    "application/x-pdf",
    "application/acrobat",
    "applications/vnd.pdf",
    "text/pdf",
    "text/x-pdf",
}
FOLLOW_UP_RE = re.compile(
    r"\b(it|that|this|those|these|more|example|simpler|elaborate|why|clarify|step)\b",
    re.IGNORECASE,
)


def _format_doc_row(row, chat_history: list[dict] | None = None) -> dict:
    chunks = json.loads(row["chunks_json"] or "[]")
    empty_pages = json.loads(row["empty_pages_json"] or "[]")
    return {
        "id": row["id"],
        "name": row["name"],
        "subject": row["subject"],
        "pages": row["pages"],
        "sizeLabel": f"{max(0.01, row['size_bytes'] / (1024 * 1024)):.2f} MB",
        "status": row["status"],
        "errorMessage": row["error_message"],
        "ocrUsed": bool(row["ocr_used"]),
        "emptyPagesCount": len(empty_pages),
        "uploadedAt": row["created_at"],
        "summary": row["summary"],
        "sampleQuestions": json.loads(row["sample_questions_json"] or "[]"),
        "chunkCount": len(chunks),
        "chatHistory": chat_history if chat_history is not None else [],
    }


def _load_doc_messages(conn, doc_id: str, user_id: int) -> list[dict]:
    rows = conn.execute(
        """
        SELECT id, role, content, citations_json, grounded, excerpts_json, created_at
        FROM document_messages
        WHERE document_id = ? AND user_id = ?
        ORDER BY created_at ASC
        LIMIT 60
        """,
        (doc_id, user_id),
    ).fetchall()
    return [
        {
            "id": r["id"],
            "role": r["role"],
            "content": r["content"],
            "citations": json.loads(r["citations_json"] or "[]"),
            "grounded": bool(r["grounded"]),
            "excerpts": json.loads(r["excerpts_json"] or "[]"),
            "timestamp": r["created_at"],
        }
        for r in rows
    ]


@pdf_bp.get("")
@login_required
def list_documents():
    user_id = int(session["user_id"])
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT * FROM uploaded_documents
            WHERE user_id = ?
            ORDER BY created_at DESC
            """,
            (user_id,),
        ).fetchall()
        docs = [
            _format_doc_row(r, _load_doc_messages(conn, r["id"], user_id))
            for r in rows
        ]
        return jsonify({"documents": docs})
    finally:
        conn.close()


@pdf_bp.get("/<doc_id>")
@login_required
def get_document(doc_id: str):
    if not DOC_ID_RE.match(doc_id):
        return jsonify({"error": "Invalid document ID."}), 400
    user_id = int(session["user_id"])
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT * FROM uploaded_documents WHERE id = ? AND user_id = ?",
            (doc_id, user_id),
        ).fetchone()
        if row is None:
            return jsonify({"error": "Document not found."}), 404
        history = _load_doc_messages(conn, doc_id, user_id)
        return jsonify({"document": _format_doc_row(row, history)})
    finally:
        conn.close()


@pdf_bp.get("/<doc_id>/status")
@login_required
def get_document_status(doc_id: str):
    if not DOC_ID_RE.match(doc_id):
        return jsonify({"error": "Invalid document ID."}), 400
    user_id = int(session["user_id"])
    conn = get_connection()
    try:
        row = conn.execute(
            """
            SELECT id, status, pages, chunks_json, ocr_used, error_message
            FROM uploaded_documents
            WHERE id = ? AND user_id = ?
            """,
            (doc_id, user_id),
        ).fetchone()
        if row is None:
            return jsonify({"error": "Document not found."}), 404
        return jsonify(
            {
                "id": row["id"],
                "status": row["status"],
                "pages": row["pages"],
                "chunkCount": len(json.loads(row["chunks_json"] or "[]")),
                "ocrUsed": bool(row["ocr_used"]),
                "errorMessage": row["error_message"],
            }
        )
    finally:
        conn.close()


@pdf_bp.post("/upload")
@login_required
def upload_pdf():
    user_id = int(session["user_id"])
    if "file" not in request.files:
        return jsonify({"error": "No PDF file provided."}), 400

    uploaded = request.files["file"]
    raw_name = uploaded.filename or "document.pdf"
    mime = (uploaded.mimetype or "").lower()
    if mime not in PDF_MIME_TYPES and not raw_name.lower().endswith(".pdf"):
        return jsonify({"error": "Only PDF files (.pdf) are allowed."}), 400

    raw_bytes = uploaded.read()
    if not raw_bytes:
        return jsonify({"error": "Uploaded file is empty."}), 400
    if len(raw_bytes) > Config.MAX_CONTENT_LENGTH:
        return jsonify({"error": f"PDF exceeds the {Config.MAX_UPLOAD_MB} MB limit."}), 413
    if not is_valid_pdf_bytes(raw_bytes):
        return jsonify({"error": "The uploaded file does not appear to be a valid PDF document."}), 400

    sha256 = compute_sha256(raw_bytes)
    conn = get_connection()
    try:
        existing = conn.execute(
            """
            SELECT * FROM uploaded_documents
            WHERE user_id = ? AND sha256 = ? AND status = 'READY'
            LIMIT 1
            """,
            (user_id, sha256),
        ).fetchone()
        if existing is not None:
            history = _load_doc_messages(conn, existing["id"], user_id)
            return jsonify({"document": _format_doc_row(existing, history), "duplicate": True}), 200
    finally:
        conn.close()

    safe_name = sanitize_filename(raw_name)
    subject = str(request.form.get("subject", "Uploaded Material")).strip()[:80] or "Uploaded Material"
    doc_id = f"doc-{uuid.uuid4().hex[:12]}"

    # Separate PDF extraction errors from Gemini API errors
    try:
        extracted = extract_pdf_pages_structured(raw_bytes)
    except PdfExtractionError as exc:
        return jsonify({"error": str(exc)}), 422

    pages = extracted["pages"]
    ocr_used = False
    chunks, empty_pages = chunk_pages(pages, doc_id)

    if not chunks:
        if extracted["isScanned"]:
            ocr_pages, ocr_error = ocr_pdf_pages_if_available(raw_bytes)
            if ocr_pages:
                ocr_chunks, ocr_empty = chunk_pages(ocr_pages, doc_id)
                if ocr_chunks:
                    pages = ocr_pages
                    chunks = ocr_chunks
                    empty_pages = ocr_empty
                    ocr_used = True
            if not chunks:
                return (
                    jsonify(
                        {
                            "error": ocr_error
                            or "No readable text could be extracted from this scanned PDF."
                        }
                    ),
                    422,
                )
        else:
            return (
                jsonify({"error": "No readable text could be extracted from this PDF."}),
                422,
            )

    # Fallback summary ensures upload succeeds swiftly even if summary AI call fails
    first_preview = next((c["content"][:180] for c in chunks if c.get("content")), "")
    summary = (
        f"Indexed {extracted['totalPages']} "
        f"{'page' if extracted['totalPages'] == 1 else 'pages'} "
        f"({len(chunks)} chunks)."
        + (f' Preview: "{first_preview}..."' if first_preview else "")
    )
    sample_questions = [
        "What are the main concepts covered in this document?",
        "Summarize the key definitions from these notes.",
    ]

    try:
        meta = generate_pdf_summary(safe_name, chunks)
        summary = meta["summary"] or summary
        if meta["sampleQuestions"]:
            sample_questions = meta["sampleQuestions"]
    except Exception:
        # Non-fatal: document is still extracted, indexed, and queryable
        pass

    conn = get_connection()
    try:
        conn.execute(
            """
            INSERT INTO uploaded_documents
                (id, user_id, name, subject, pages, size_bytes, sha256, status,
                 ocr_used, empty_pages_json, summary, chunks_json, sample_questions_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'READY', ?, ?, ?, ?, ?)
            """,
            (
                doc_id,
                user_id,
                safe_name,
                subject,
                extracted["totalPages"],
                len(raw_bytes),
                sha256,
                1 if ocr_used else 0,
                json.dumps(empty_pages),
                summary,
                json.dumps(chunks),
                json.dumps(sample_questions),
            ),
        )
        conn.commit()
    finally:
        conn.close()

    return (
        jsonify(
            {
                "document": {
                    "id": doc_id,
                    "name": safe_name,
                    "subject": subject,
                    "pages": extracted["totalPages"],
                    "sizeLabel": f"{max(0.01, len(raw_bytes) / (1024 * 1024)):.2f} MB",
                    "status": "READY",
                    "errorMessage": None,
                    "ocrUsed": ocr_used,
                    "emptyPagesCount": len(empty_pages),
                    "uploadedAt": "Just now",
                    "summary": summary,
                    "sampleQuestions": sample_questions,
                    "chunkCount": len(chunks),
                    "chatHistory": [],
                },
                "duplicate": False,
            }
        ),
        201,
    )


@pdf_bp.post("/<doc_id>/ask")
@login_required
def ask_pdf(doc_id: str):
    if not DOC_ID_RE.match(doc_id):
        return jsonify({"error": "Invalid document ID."}), 400
    user_id = int(session["user_id"])
    body = request.get_json(silent=True) or {}
    question = str(body.get("question", "")).strip()[:2000]
    if not question:
        return jsonify({"error": "Question cannot be empty."}), 400

    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT name, status, chunks_json FROM uploaded_documents WHERE id = ? AND user_id = ?",
            (doc_id, user_id),
        ).fetchone()
        if row is None:
            return jsonify({"error": "Document not found."}), 404
        if row["status"] != "READY":
            return jsonify({"error": "This document is not ready for questions yet."}), 409
        chunks = json.loads(row["chunks_json"] or "[]")
        doc_name = row["name"]
        history_rows = _load_doc_messages(conn, doc_id, user_id)
    finally:
        conn.close()

    retrieval = retrieve_relevant_chunks(chunks, question, top_k=5)
    excerpts = retrieval["chunks"]

    if not excerpts and history_rows and FOLLOW_UP_RE.search(question):
        prev_grounded = next(
            (h for h in reversed(history_rows) if h["role"] == "assistant" and h["grounded"] and h["citations"]),
            None,
        )
        if prev_grounded:
            prev_pages = set(prev_grounded["citations"])
            excerpts = [c for c in chunks if int(c.get("page", 0)) in prev_pages][:4]

    if not excerpts:
        answer_text = "That information is not available in the uploaded document."
        result = {"answer": answer_text, "citations": [], "grounded": False, "excerpts": []}
    else:
        history_turns = [{"role": h["role"], "content": h["content"]} for h in history_rows[-6:]]
        try:
            result = generate_pdf_answer(question, excerpts, history=history_turns, doc_name=doc_name)
        except Exception as exc:
            status, message = map_gemini_error(exc)
            return jsonify({"error": message}), status

        cited_set = set(result["citations"])
        result["excerpts"] = (
            [
                {"page": int(c["page"]), "snippet": str(c["content"])[:220]}
                for c in excerpts
                if not cited_set or int(c["page"]) in cited_set
            ][:3]
            if result["grounded"]
            else []
        )

    conn = get_connection()
    try:
        conn.execute(
            """
            INSERT INTO document_messages
                (id, document_id, user_id, role, content, citations_json, grounded, excerpts_json)
            VALUES (?, ?, ?, 'user', ?, '[]', 0, '[]')
            """,
            (f"dm-{uuid.uuid4().hex[:12]}", doc_id, user_id, question),
        )
        conn.execute(
            """
            INSERT INTO document_messages
                (id, document_id, user_id, role, content, citations_json, grounded, excerpts_json)
            VALUES (?, ?, ?, 'assistant', ?, ?, ?, ?)
            """,
            (
                f"dm-{uuid.uuid4().hex[:12]}",
                doc_id,
                user_id,
                result["answer"],
                json.dumps(result["citations"]),
                1 if result["grounded"] else 0,
                json.dumps(result["excerpts"]),
            ),
        )
        conn.commit()
    finally:
        conn.close()

    return jsonify(result)


@pdf_bp.delete("/<doc_id>/chat")
@login_required
def clear_pdf_chat(doc_id: str):
    if not DOC_ID_RE.match(doc_id):
        return jsonify({"error": "Invalid document ID."}), 400
    user_id = int(session["user_id"])
    conn = get_connection()
    try:
        owner = conn.execute(
            "SELECT id FROM uploaded_documents WHERE id = ? AND user_id = ?",
            (doc_id, user_id),
        ).fetchone()
        if owner is None:
            return jsonify({"error": "Document not found."}), 404
        conn.execute(
            "DELETE FROM document_messages WHERE document_id = ? AND user_id = ?",
            (doc_id, user_id),
        )
        conn.commit()
        return jsonify({"cleared": True})
    finally:
        conn.close()


@pdf_bp.delete("/<doc_id>")
@login_required
def delete_pdf(doc_id: str):
    if not DOC_ID_RE.match(doc_id):
        return jsonify({"error": "Invalid document ID."}), 400
    user_id = int(session["user_id"])
    conn = get_connection()
    try:
        cur = conn.execute(
            "DELETE FROM uploaded_documents WHERE id = ? AND user_id = ?",
            (doc_id, user_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            return jsonify({"error": "Document not found."}), 404
        return jsonify({"deleted": True})
    finally:
        conn.close()
