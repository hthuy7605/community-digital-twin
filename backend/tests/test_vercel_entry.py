"""Verify Vercel Services config and backend/main.py ASGI entrypoint."""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ENTRY = REPO_ROOT / "backend" / "main.py"
VERCEL_CONFIG = REPO_ROOT / "vercel.json"


def test_vercel_services_config_structure() -> None:
    cfg = json.loads(VERCEL_CONFIG.read_text(encoding="utf-8"))
    assert set(cfg["services"].keys()) == {"backend", "frontend"}
    assert cfg["services"]["backend"]["root"] == "backend"
    assert cfg["services"]["backend"]["framework"] == "fastapi"
    assert cfg["services"]["backend"]["entrypoint"] == "main:app"
    assert cfg["services"]["frontend"]["root"] == "frontend"
    assert cfg["services"]["frontend"]["framework"] == "vite"

    # Top-level build/runtime keys are invalid in Vercel Services mode
    for forbidden in ("buildCommand", "installCommand", "outputDirectory", "functions"):
        assert forbidden not in cfg

    rewrites = cfg["rewrites"]
    assert rewrites[0] == {"source": "/api/(.*)", "destination": {"service": "backend"}}
    assert rewrites[1] == {"source": "/(.*)", "destination": {"service": "frontend"}}


def test_backend_vercel_entrypoint_serves_api_without_lifespan(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    assert BACKEND_ENTRY.is_file(), f"Missing backend entrypoint at {BACKEND_ENTRY}"

    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("DATABASE_PATH", str(tmp_path / "vercel_tmp.db"))

    spec = importlib.util.spec_from_file_location("vercel_backend_main", BACKEND_ENTRY)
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
