"""ASGI entrypoint for Vercel Services (`entrypoint: "main:app"`) and local runs."""

from __future__ import annotations

import sys
from pathlib import Path

_SRC_DIR = str(Path(__file__).resolve().parent / "src")
if _SRC_DIR not in sys.path:
    sys.path.insert(0, _SRC_DIR)

from community_twin.main import create_app  # noqa: E402

app = create_app()
app.state.repo.initialize()
