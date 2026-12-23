# Local code search with EmbeddingGemma 2

Search your codebase in plain English, entirely on your own machine.
This example uses Google's open [EmbeddingGemma 2](https://huggingface.co/google/embeddinggemma-2)
model (Apache 2.0) with sentence-transformers. It indexes a folder of code once,
then answers questions such as "where do we refresh the auth token?"

Full walkthrough: [EmbeddingGemma 2 tutorial on The WWW Magazine](https://thewwwmagazine.com/embeddinggemma-2-code-search/)

## Requirements

- Python 3.10 or later
- About 3 GB of free RAM (the model runs in float32 on CPU)
- An internet connection for the first run only, to download the model weights (a few gigabytes)

## Setup

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -U -r requirements.txt
```

The `-U` matters: EmbeddingGemma 2 is built on Gemma 4, so it needs recent versions of
`transformers` and `sentence-transformers`.

## Use

```bash
# 1. Index a project (saves to .codesearch/ inside that project)
python codesearch.py index ~/code/my-app

# 2. Ask questions
python codesearch.py search "where is the offline sync retried?" --path ~/code/my-app
python codesearch.py search "form validation for email" --path ~/code/my-app -k 10
```

Re-run `index` after big changes to the code.

## How it works

1. Walks the folder, skipping `node_modules`, build output and hidden folders.
2. Splits each file into 60-line chunks with 15 lines of overlap.
3. Embeds each chunk as `title: <path> | text: <code>`, the document format from the model card.
4. Embeds your question as `task: code retrieval | query: <question>`.
5. Ranks chunks by cosine similarity and prints the best matches.

Vectors are cut to 256 dimensions (Matryoshka truncation) and re-normalized,
which the model card describes as near-lossless and saves two-thirds of the storage.

## Settings

Edit the constants at the top of `codesearch.py`:

| Setting | Default | Notes |
|---|---|---|
| `DIMS` | 256 | 768, 512, 256 or 128 |
| `CHUNK_LINES` | 60 | Lines per chunk |
| `OVERLAP` | 15 | Lines shared between chunks |
| `CODE_EXTENSIONS` | common languages | File types to index |

Set `CODESEARCH_MODEL` to use a different model ID or a local path.

## What gets indexed (and what doesn't)

- Inside a git repo, only files git would track are indexed, so anything in `.gitignore` is skipped.
- Symlinks, `.env*` files and common secret files (`secrets.json`, `credentials.json`, `service-account.json`) are skipped.
- The index in `.codesearch/` contains **copies of your source code**. It writes its own `.gitignore`,
  so git ignores it automatically. Don't upload or share that folder.
- Check what you index on private or client projects. Add other sensitive file names to `SKIP_FILES`.

## Notes

- The model loads **text-only** (`config_kwargs={"vision_config": None, "audio_config": None}`),
  which the model card lists as the ~270M text model instead of the full ~740M multimodal one.

- Do not run the model in float16. The model card warns it returns broken embeddings.
  The script uses bfloat16 on GPUs that support it and float32 everywhere else.
- The index is plain NumPy and JSON. For very large repos, store the vectors in a
  vector database such as Qdrant or pgvector instead.

## Licence

Example code: MIT. EmbeddingGemma 2 model: Apache 2.0.
