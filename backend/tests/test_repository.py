"""Tests for environment configuration and SQLite synthetic scenario repository."""

from __future__ import annotations

from pathlib import Path

import pytest

from community_twin.config import load_settings
from community_twin.storage.repository import ScenarioRepository


def test_load_settings_reads_env(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    db_file = tmp_path / "nested" / "twin.db"
    monkeypatch.setenv("HOST", "127.0.0.1")
    monkeypatch.setenv("PORT", "8080")
    monkeypatch.setenv("DATABASE_PATH", str(db_file))
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:5173, http://127.0.0.1:3000 ")
    settings = load_settings()
    assert settings.host == "127.0.0.1"
    assert settings.port == 8080
    assert settings.database_path == db_file
    assert settings.cors_origins == ["http://localhost:5173", "http://127.0.0.1:3000"]


def test_repository_creates_parent_dirs_and_crud_roundtrip(tmp_path: Path) -> None:
    repo = ScenarioRepository(tmp_path / "deep" / "dir" / "scenarios.db")
    repo.initialize()
    assert repo.ping() is True
    assert repo.list_scenarios() == []

    created = repo.create_scenario(
        name="Storm Drill Alpha",
        description="Synthetic coastal scenario",
        config={"population": 5000, "horizon_days": 30},
    )
    assert created.id
    assert created.name == "Storm Drill Alpha"
    assert created.description == "Synthetic coastal scenario"
    assert created.config == {"population": 5000, "horizon_days": 30}

    fetched = repo.get_scenario(created.id)
    assert fetched == created
    assert len(repo.list_scenarios()) == 1

    assert repo.delete_scenario(created.id) is True
    assert repo.delete_scenario(created.id) is False
    assert repo.get_scenario(created.id) is None


def test_repository_rejects_blank_name(tmp_path: Path) -> None:
    repo = ScenarioRepository(tmp_path / "scenarios.db")
    repo.initialize()
    with pytest.raises(ValueError, match="name"):
        repo.create_scenario(name="   ", description="", config={"population": 5000})
