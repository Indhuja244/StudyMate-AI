import hashlib
import math
import re
from collections import Counter
from typing import Any

import fitz  # PyMuPDF

TOKEN_RE = re.compile(r"[a-z0-9]{2,}")
STOP_WORDS = {
    "the", "and", "for", "that", "this", "with", "from", "are", "was", "were",
    "have", "has", "had", "not", "but", "can", "could", "will", "would", "what",
    "when", "where", "which", "who", "how", "why", "into", "about", "than",
    "then", "them", "they", "their", "there", "been", "being", "also", "more",
    "some", "such", "your", "you", "our", "its", "please", "explain", "summary",
    "summarize", "overview", "example",
}
BROAD_QUERY_RE = re.compile(
    r"\b(summari[sz]e|overview|main (idea|topic|concept|point)|"
    r"what is this (pdf|document|file) about|key takeaway|table of contents)\b",
    re.IGNORECASE,
)

SMALL_DOC_MAX_CHARS = 3600
RELEVANCE_MIN_SCORE = 0.25


class PdfExtractionError(Exception):
    def __init__(self, message: str, code: str = "PARSE_ERROR"):
        super().__init__(message)
        self.code = code


def compute_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def normalize_text(raw: str) -> str:
    cleaned = (raw or "").replace("\r\n", "\n").replace("\x00", "")
    cleaned = re.sub(r"[ \t]+\n", "\n", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)
    return cleaned.strip()


def tokenize(text: str) -> list[str]:
    return [t for t in TOKEN_RE.findall(text.lower()) if t not in STOP_WORDS]


def extract_pdf_pages_structured(pdf_bytes: bytes) -> dict[str, Any]:
    """
    Extract text from every page using PyMuPDF while detecting encrypted,
    corrupted, empty, and scanned/image-only documents.
    """
    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except Exception as exc:
        raise PdfExtractionError(
            "This PDF appears corrupted or unreadable. Please export a fresh copy.",
            code="CORRUPTED",
        ) from exc

    try:
        if doc.is_encrypted:
            raise PdfExtractionError(
                "This PDF is password-protected. Please remove the password and upload it again.",
                code="ENCRYPTED",
            )
        if doc.page_count == 0:
            raise PdfExtractionError(
                "This PDF contains zero pages.",
                code="EMPTY",
            )

        pages: list[dict[str, Any]] = []
        image_only_pages = 0
        for idx in range(doc.page_count):
            page = doc.load_page(idx)
            raw_text = normalize_text(page.get_text("text") or "")
            has_images = len(page.get_images(full=False)) > 0
            if not raw_text and has_images:
                image_only_pages += 1
            pages.append(
                {
                    "page": idx + 1,
                    "text": raw_text,
                    "hasImages": has_images,
                }
            )

        total_chars = sum(len(p["text"]) for p in pages)
        is_scanned = total_chars == 0 and image_only_pages > 0
        return {
            "totalPages": doc.page_count,
            "pages": pages,
            "isScanned": is_scanned,
            "imageOnlyPages": image_only_pages,
        }
    finally:
        doc.close()


def ocr_pdf_pages_if_available(pdf_bytes: bytes) -> tuple[list[dict[str, Any]] | None, str | None]:
    """
    Optional OCR path for scanned PDFs using pytesseract + Pillow if installed.
    Returns (pages, error_reason). Never pretends extraction succeeded.
    """
    try:
        import io
        import pytesseract
        from PIL import Image
    except ImportError:
        return (
            None,
            "This appears to be a scanned/image-only PDF and OCR dependencies "
            "(pytesseract, Pillow, and system Tesseract) are not installed on the server.",
        )

    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        if doc.is_encrypted:
            return None, "This PDF is password-protected."
        pages: list[dict[str, Any]] = []
        for idx in range(doc.page_count):
            page = doc.load_page(idx)
            pix = page.get_pixmap(dpi=200)
            img = Image.open(io.BytesIO(pix.tobytes("png")))
            text = normalize_text(pytesseract.image_to_string(img) or "")
            pages.append({"page": idx + 1, "text": text, "hasImages": True})
        return pages, None
    except Exception:
        return (
            None,
            "OCR processing failed (verify the Tesseract binary is installed and readable).",
        )
    finally:
        doc.close()


def chunk_pages(
    pages: list[dict[str, Any]],
    doc_id: str,
    chunk_size: int = 1000,
    overlap: int = 160,
) -> tuple[list[dict[str, Any]], list[int]]:
    chunks: list[dict[str, Any]] = []
    empty_pages: list[int] = []
    step = max(200, chunk_size - overlap)
    chunk_idx = 0

    for entry in pages:
        page_num = int(entry.get("page", 1))
        normalized = re.sub(r"\s+", " ", str(entry.get("text", "")).strip())
        if not normalized:
            empty_pages.append(page_num)
            continue

        start = 0
        while start < len(normalized):
            end = min(len(normalized), start + chunk_size)
            slice_end = end
            if end < len(normalized):
                last_space = normalized.rfind(" ", start + 250, end)
                if last_space > start:
                    slice_end = last_space
            content = normalized[start:slice_end].strip()
            if content:
                chunks.append(
                    {
                        "id": f"{doc_id}-c{chunk_idx}",
                        "docId": doc_id,
                        "page": page_num,
                        "content": content,
                    }
                )
                chunk_idx += 1
            if slice_end >= len(normalized):
                break
            start = max(slice_end - overlap, start + 1)

    return chunks, empty_pages


def retrieve_relevant_chunks(
    chunks: list[dict[str, Any]], query: str, top_k: int = 5
) -> dict[str, Any]:
    if not chunks:
        return {"chunks": [], "matchedRelevant": False, "usedFullContext": False}

    total_chars = sum(len(str(c.get("content", ""))) for c in chunks)
    if BROAD_QUERY_RE.search(query):
        if total_chars <= SMALL_DOC_MAX_CHARS:
            return {
                "chunks": chunks[:top_k],
                "matchedRelevant": True,
                "usedFullContext": True,
            }
        step = max(1, len(chunks) // 6)
        rep = [chunks[i] for i in range(0, len(chunks), step)][:6]
        return {"chunks": rep, "matchedRelevant": True, "usedFullContext": False}

    q_tokens = tokenize(query)
    if not q_tokens:
        return {"chunks": [], "matchedRelevant": False, "usedFullContext": False}

    doc_tokens = [tokenize(str(c.get("content", ""))) for c in chunks]
    num_docs = len(chunks)
    df: Counter[str] = Counter()
    for tokens in doc_tokens:
        for t in set(tokens):
            df[t] += 1

    scored: list[tuple[float, dict[str, Any]]] = []
    q_set = set(q_tokens)
    q_lower = query.lower().strip()
    for idx, tokens in enumerate(doc_tokens):
        if not tokens:
            continue
        tf = Counter(tokens)
        score = 0.0
        for term in q_set:
            if tf[term] > 0:
                idf = math.log((num_docs + 1) / (df[term] + 1)) + 1.0
                score += (tf[term] / len(tokens)) * idf
        if len(q_lower) >= 6 and q_lower in str(chunks[idx].get("content", "")).lower():
            score += 0.5
        if score >= RELEVANCE_MIN_SCORE:
            scored.append((score, chunks[idx]))

    scored.sort(key=lambda item: item[0], reverse=True)
    matched = [item[1] for item in scored[:top_k]]
    if not matched:
        return {"chunks": [], "matchedRelevant": False, "usedFullContext": False}
    if total_chars <= SMALL_DOC_MAX_CHARS:
        return {
            "chunks": chunks[:top_k],
            "matchedRelevant": True,
            "usedFullContext": True,
        }
    return {
        "chunks": matched,
        "matchedRelevant": True,
        "usedFullContext": False,
    }
