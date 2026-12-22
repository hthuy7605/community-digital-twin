"""Vercel Serverless ASGI entrypoint for the Community Digital Twin FastAPI backend."""

from __future__ import annotations

import sys
from pathlib import Path

_BACKEND_SRC = str(Path(__file__).resolve().parent.parent / "backend" / "src")
if _BACKEND_SRC not in sys.path:
    sys.path.insert(0, _BACKEND_SRC)

from community_twin.main import create_app  # noqa: E402

app = create_app()
app.state.repo.initialize()
