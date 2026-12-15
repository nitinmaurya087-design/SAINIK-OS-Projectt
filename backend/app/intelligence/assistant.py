from collections import defaultdict, deque
import os
from pathlib import Path
import time
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

_MANUALS_DIR = Path(__file__).resolve().parents[2] / "manuals"
_CHUNKS: list[dict[str, str]] = []
_VECTORIZER: TfidfVectorizer | None = None
_MATRIX = None

_ASSISTANT_RATE: dict[int, deque[float]] = defaultdict(deque)
ASSISTANT_LIMIT_PER_MIN = 20


def _load_chunks() -> None:
    global _CHUNKS, _VECTORIZER, _MATRIX
    if _CHUNKS:
        return
    chunks: list[dict[str, str]] = []
    if _MANUALS_DIR.exists():
        for md_file in sorted(_MANUALS_DIR.glob("*.md")):
            text = md_file.read_text(encoding="utf-8")
            sections = text.split("\n## ")
            for idx, sec in enumerate(sections):
                lines = [l.strip() for l in sec.strip().splitlines() if l.strip()]
                if not lines:
                    continue
                title = lines[0].lstrip("# ").strip()
                body = " ".join(lines[1:]) or title
                chunks.append(
                    {
                        "chunk_id": f"{md_file.name}#s{idx}",
                        "source": md_file.name,
                        "title": title,
                        "text": f"{title}: {body}",
                    }
                )
    _CHUNKS = chunks
    if chunks:
        _VECTORIZER = TfidfVectorizer(
            ngram_range=(1, 2),
            stop_words=None,
            token_pattern=r"(?u)[^\s.,;:!?()\[\]{}\"']{2,}",
        )
        _MATRIX = _VECTORIZER.fit_transform([c["text"] for c in chunks])


def query_maintenance_assistant(user_id: int, question: str) -> dict[str, Any]:
    now = time.time()
    bucket = _ASSISTANT_RATE[user_id]
    while bucket and now - bucket[0] > 60:
        bucket.popleft()
    if len(bucket) >= ASSISTANT_LIMIT_PER_MIN:
        return {
            "rate_limited": True,
            "supported": False,
            "answer": "Rate limit exceeded (20 queries/min). Please wait a moment before asking again.",
            "citations": [],
            "mode": "rate_limited",
            "is_synthetic_demo": True,
        }
    bucket.append(now)

    _load_chunks()
    q = question.strip()
    if not _CHUNKS or _VECTORIZER is None or _MATRIX is None:
        return {
            "rate_limited": False,
            "supported": False,
            "answer": "No local Markdown manuals found. Please log a fault report for technician inspection.",
            "citations": [],
            "mode": "local_tfidf_rag",
            "is_synthetic_demo": True,
        }

    q_vec = _VECTORIZER.transform([q])
    sims = cosine_similarity(q_vec, _MATRIX).flatten()
    ranked_idx = sims.argsort()[::-1][:3]

    top_score = float(sims[ranked_idx[0]]) if len(ranked_idx) > 0 else 0.0
    if top_score < 0.08:
        return {
            "rate_limited": False,
            "supported": False,
            "answer": (
                "Unsupported query: no matching procedure found in the local maintenance manuals. "
                "Try asking about cooling/overheat, hydraulic pressure, battery/voltage, rotor gimbal, alternator, or air brakes."
            ),
            "citations": [],
            "mode": "local_tfidf_rag",
            "is_synthetic_demo": True,
        }

    citations = []
    snippets = []
    for idx in ranked_idx:
        score = float(sims[idx])
        if score < 0.06:
            continue
        ch = _CHUNKS[idx]
        citations.append(
            {
                "source": ch["source"],
                "title": ch["title"],
                "excerpt": ch["text"][:220],
                "score": round(score, 4),
            }
        )
        snippets.append(f"[{ch['source']} — {ch['title']}] {ch['text']}")

    mode = "local_tfidf_rag"
    answer = f"Recommended procedure based on local maintenance manuals:\n\n" + "\n\n".join(snippets)

    # Optional free local Ollama synthesis if explicitly configured
    ollama_url = os.getenv("OLLAMA_URL", "").strip()
    if ollama_url:
        try:
            import requests

            resp = requests.post(
                f"{ollama_url.rstrip('/')}/api/generate",
                json={
                    "model": os.getenv("OLLAMA_MODEL", "llama3.2"),
                    "prompt": f"Answer concisely using only these manual excerpts:\n{chr(10).join(snippets)}\n\nQuestion: {q}",
                    "stream": False,
                },
                timeout=4,
            )
            if resp.ok and resp.json().get("response"):
                answer = str(resp.json()["response"]).strip()
                mode = "local_ollama_rag"
        except Exception:
            pass

    return {
        "rate_limited": False,
        "supported": True,
        "answer": answer,
        "citations": citations,
        "mode": mode,
        "is_synthetic_demo": True,
    }
