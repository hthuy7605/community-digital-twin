"""Verify Vercel serverless ASGI entrypoint works with and without ASGI lifespan."""

from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[2]
VERCEL_ENTRY = REPO_ROOT / "api" / "index.py"


def test_vercel_entrypoint_serves_api_without_lifespan(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    assert VERCEL_ENTRY.is_file(), f"Missing Vercel entrypoint at {VERCEL_ENTRY}"

    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("DATABASE_PATH", str(tmp_path / "vercel_tmp.db"))

    spec = importlib.util.spec_from_file_location("vercel_api_index", VERCEL_ENTRY)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    # Deliberately call TestClient WITHOUT a `with` block to simulate
    # serverless ASGI bridges that skip lifespan startup events.
    client = TestClient(module.app)
    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok", "database": "ok"}

    presets = client.get("/api/v1/presets")
    assert presets.status_code == 200
    assert len(presets.json()) == 4

    sim = client.post("/api/v1/simulate", json=presets.json()[0]["config"])
    assert sim.status_code == 200
    assert set(sim.json()["baseline"]["resources"].keys()) == {"water", "food", "power"}
