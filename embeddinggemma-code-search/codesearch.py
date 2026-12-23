"""Local semantic code search with EmbeddingGemma 2.

Usage:
    python codesearch.py index /path/to/repo
    python codesearch.py search "where do we refresh the auth token?"

The index is saved in .codesearch/ inside the folder you index.
Everything runs on your own machine after the first model download.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np

MODEL_ID = os.environ.get("CODESEARCH_MODEL", "google/embeddinggemma-2")
DIMS = 256            # Matryoshka size: 768, 512, 256 or 128
CHUNK_LINES = 60      # lines per chunk
OVERLAP = 15          # lines shared between neighbouring chunks
MAX_FILE_BYTES = 200_000
INDEX_DIR = ".codesearch"
SKIP_FILES = {"secrets.json", "credentials.json", "service-account.json"}

CODE_EXTENSIONS = {
    ".py", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".vue", ".svelte",
    ".go", ".rs", ".java", ".kt", ".swift", ".rb", ".php", ".c", ".h",
    ".cpp", ".hpp", ".cs", ".scss", ".css", ".html", ".sql", ".sh",
    ".md", ".json", ".yaml", ".yml", ".toml",
}
SKIP_DIRS = {
    ".git", "node_modules", "dist", "build", ".next", ".angular", "www",
    "android", "ios", "__pycache__", ".venv", "venv", "target", INDEX_DIR,
}


def load_model():
    """Load EmbeddingGemma 2 for text only.

    Skipping the vision and audio encoders loads the ~270M text model instead of
    the full ~740M multimodal one, as the model card describes. Uses bfloat16 on
    GPUs that support it, else float32: the model card warns that float16 gives
    broken embeddings, so we never use it.
    """
    import torch
    from sentence_transformers import SentenceTransformer

    if torch.cuda.is_available() and torch.cuda.is_bf16_supported():
        dtype = torch.bfloat16
    else:
        dtype = torch.float32
    return SentenceTransformer(
        MODEL_ID,
        model_kwargs={"torch_dtype": dtype},
        config_kwargs={"vision_config": None, "audio_config": None},
    )


def git_files(root: Path):
    """Files git would track here (respects .gitignore), or None if not a git repo."""
    try:
        out = subprocess.run(
            ["git", "-C", str(root), "ls-files", "--cached", "--others", "--exclude-standard", "-z"],
            capture_output=True, check=True,
        ).stdout.decode("utf-8", "replace")
    except (OSError, subprocess.CalledProcessError):
        return None
    return {p for p in out.split("\0") if p}


def iter_code_files(root: Path):
    allowed = git_files(root)  # None outside a git repo: fall back to SKIP_DIRS only
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS and not d.startswith(".")]
        for name in sorted(filenames):
            path = Path(dirpath) / name
            if path.is_symlink() or path.suffix.lower() not in CODE_EXTENSIONS:
                continue
            if name.startswith(".env") or name in SKIP_FILES:
                continue
            if allowed is not None and path.relative_to(root).as_posix() not in allowed:
                continue
            try:
                if path.stat().st_size > MAX_FILE_BYTES:
                    continue
                text = path.read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError):
                continue
            if text.strip():
                yield path, text


def chunk_file(text: str):
    """Split a file into overlapping chunks of lines. Returns (start, end, text)."""
    lines = text.splitlines()
    step = CHUNK_LINES - OVERLAP
    chunks = []
    for start in range(0, max(len(lines), 1), step):
        part = lines[start:start + CHUNK_LINES]
        if not "".join(part).strip():
            continue
        chunks.append((start + 1, start + len(part), "\n".join(part)))
        if start + CHUNK_LINES >= len(lines):
            break
    return chunks


def document_text(rel_path: str, code: str) -> str:
    # Document format for code retrieval, from the EmbeddingGemma 2 model card.
    return f"title: {rel_path} | text: {code}"


def query_text(query: str) -> str:
    # Query format for code retrieval, from the EmbeddingGemma 2 model card.
    return f"task: code retrieval | query: {query}"


def embed(model, texts: list[str], batch_size: int = 16) -> np.ndarray:
    vectors = model.encode(
        texts,
        batch_size=batch_size,
        truncate_dim=DIMS,
        normalize_embeddings=True,
        show_progress_bar=len(texts) > batch_size,
    )
    return np.asarray(vectors, dtype=np.float32)


def build_index(root: Path, model) -> int:
    root = root.resolve()
    chunks, texts = [], []
    for path, text in iter_code_files(root):
        rel = path.relative_to(root).as_posix()
        for start, end, code in chunk_file(text):
            chunks.append({"file": rel, "start": start, "end": end, "code": code})
            texts.append(document_text(rel, code))

    if not chunks:
        print("No code files found.", file=sys.stderr)
        return 0

    vectors = embed(model, texts)
    out = root / INDEX_DIR
    out.mkdir(exist_ok=True)
    # The index contains copies of your source code. This file keeps the whole
    # folder out of git, so it is never committed or pushed by accident.
    (out / ".gitignore").write_text("*\n", encoding="utf-8")
    np.save(out / "vectors.npy", vectors)
    (out / "chunks.json").write_text(
        json.dumps({"model": MODEL_ID, "dims": DIMS, "chunks": chunks}), encoding="utf-8"
    )
    return len(chunks)


def search(root: Path, query: str, model, top_k: int = 5):
    out = root.resolve() / INDEX_DIR
    if not (out / "vectors.npy").exists():
        raise SystemExit(f"No index in {root}. Run: python codesearch.py index {root}")

    vectors = np.load(out / "vectors.npy")
    meta = json.loads((out / "chunks.json").read_text(encoding="utf-8"))
    if meta["dims"] != DIMS or meta["model"] != MODEL_ID:
        raise SystemExit("The index was built with different settings. Rebuild it.")

    q = embed(model, [query_text(query)])[0]
    scores = vectors @ q  # vectors are normalized, so this is cosine similarity
    best = np.argsort(-scores)[:top_k]
    return [(float(scores[i]), meta["chunks"][i]) for i in best]


def main(argv=None):
    parser = argparse.ArgumentParser(description="Local code search with EmbeddingGemma 2")
    sub = parser.add_subparsers(dest="command", required=True)

    p_index = sub.add_parser("index", help="index a folder")
    p_index.add_argument("path", nargs="?", default=".")

    p_search = sub.add_parser("search", help="search an indexed folder")
    p_search.add_argument("query")
    p_search.add_argument("--path", default=".")
    p_search.add_argument("-k", type=int, default=5)

    args = parser.parse_args(argv)
    model = load_model()

    if args.command == "index":
        count = build_index(Path(args.path), model)
        print(f"Indexed {count} chunks.")
    else:
        for score, chunk in search(Path(args.path), args.query, model, args.k):
            print(f"\n{score:.3f}  {chunk['file']}:{chunk['start']}-{chunk['end']}")
            preview = "\n".join(chunk["code"].splitlines()[:8])
            print("    " + preview.replace("\n", "\n    "))


if __name__ == "__main__":
    main()
