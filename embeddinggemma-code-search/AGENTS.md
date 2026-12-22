# AGENTS.md

Python example: local semantic code search with EmbeddingGemma 2.

## Commands
- Install: `pip install -r requirements.txt`
- Index: `python codesearch.py index <folder>`
- Search: `python codesearch.py search "<question>" --path <folder>`

## Rules
- Keep everything in `codesearch.py`; it is meant to be read in one sitting.
- Never load the model in float16 (broken embeddings). Use bfloat16 or float32.
- Keep the query and document prefixes exactly as in `query_text()` and `document_text()`.
- If you change `DIMS` or `MODEL_ID`, existing indexes must be rebuilt; `search()` checks this.
- Do not commit `.codesearch/` folders.
