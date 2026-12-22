"""FastAPI REST endpoint contract, validation, and scenario CRUD tests."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from community_twin.config import Settings
from community_twin.main import create_app


def _make_client(tmp_path: Path) -> TestClient:
    settings = Settings(
        host="127.0.0.1",
        port=8000,
        database_path=tmp_path / "api_test.db",
        cors_origins=["http://localhost:5173"],
    )
    return TestClient(create_app(settings))


def test_health_and_presets(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        health = client.get("/api/v1/health")
        assert health.status_code == 200
        assert health.json() == {"status": "ok", "database": "ok"}

        presets = client.get("/api/v1/presets")
        assert presets.status_code == 200
        data = presets.json()
        assert len(data) == 4
        assert data[0]["id"] == "coastal-storm"
        assert set(data[0]["config"]["disruptions"].keys()) == {"water", "food", "power"}


def test_simulate_valid_cross_resource_isolation_and_bounds_rejected(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        preset_cfg = client.get("/api/v1/presets").json()[0]["config"]
        resp = client.post("/api/v1/simulate", json=preset_cfg)
        assert resp.status_code == 200
        body = resp.json()
        assert set(body["baseline"]["resources"].keys()) == {"water", "food", "power"}
        assert set(body["intervention"]["resources"].keys()) == {"water", "food", "power"}
        assert set(body["comparison"].keys()) == {"water", "food", "power"}
        assert "not" in body["disclaimer"].lower()
        assert len(body["assumptions"]) >= 4

        # Cross-resource isolation check through the HTTP API
        mutated = {
            **preset_cfg,
            "disruptions": {
                **preset_cfg["disruptions"],
                "power": {**preset_cfg["disruptions"]["power"], "severity_pct": 10.0},
            },
        }
        resp2 = client.post("/api/v1/simulate", json=mutated)
        assert resp2.status_code == 200
        body2 = resp2.json()
        assert body2["baseline"]["resources"]["water"] == body["baseline"]["resources"]["water"]
        assert body2["baseline"]["resources"]["food"] == body["baseline"]["resources"]["food"]

        # Out-of-bounds payloads rejected cleanly with 422
        assert (
            client.post("/api/v1/simulate", json={**preset_cfg, "population": -50}).status_code
            == 422
        )
        assert (
            client.post("/api/v1/simulate", json={**preset_cfg, "trials": 5000}).status_code == 422
        )
        assert (
            client.post("/api/v1/simulate", json={**preset_cfg, "horizon_days": 90}).status_code
            == 422
        )
        bad_ration = {
            **preset_cfg,
            "intervention": {**preset_cfg["intervention"], "rationing_pct": 60.0},
        }
        assert client.post("/api/v1/simulate", json=bad_ration).status_code == 422


def test_scenarios_crud_lifecycle_and_validation(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        preset_cfg = client.get("/api/v1/presets").json()[0]["config"]

        blank = client.post(
            "/api/v1/scenarios",
            json={"name": "   ", "description": "", "config": preset_cfg},
        )
        assert blank.status_code == 422

        created = client.post(
            "/api/v1/scenarios",
            json={
                "name": "My Drought Drill",
                "description": "Testing water reserves",
                "config": preset_cfg,
            },
        )
        assert created.status_code == 201
        created_body = created.json()
        scenario_id = created_body["id"]
        assert created_body["name"] == "My Drought Drill"

        listed = client.get("/api/v1/scenarios")
        assert listed.status_code == 200
        assert any(item["id"] == scenario_id for item in listed.json())

        assert client.delete(f"/api/v1/scenarios/{scenario_id}").status_code == 204
        assert client.delete(f"/api/v1/scenarios/{scenario_id}").status_code == 404


def test_health_returns_503_when_database_degraded(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        client.app.state.repo.ping = lambda: False  # type: ignore[union-attr]
        health = client.get("/api/v1/health")
        assert health.status_code == 503
        assert health.json() == {"status": "degraded", "database": "error"}
