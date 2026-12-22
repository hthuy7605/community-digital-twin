"""SQLite repository for storing named synthetic scenarios (zero PII)."""

from __future__ import annotations

import json
import sqlite3
from contextlib import closing
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import uuid4

_CREATE_SCENARIOS_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS saved_scenarios (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    config_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);
"""


@dataclass(frozen=True, slots=True)
class SavedScenarioRecord:
    """Stored synthetic scenario configuration record."""

    id: str
    name: str
    description: str
    config: dict[str, Any]
    created_at: str


class ScenarioRepository:
    """Parameterized stdlib sqlite3 repository for synthetic simulation scenarios."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self._db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def initialize(self) -> None:
        """Create parent directories and ensure the scenarios schema exists."""
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self._connect()) as conn, conn:
            conn.execute(_CREATE_SCENARIOS_TABLE_SQL)

    def ping(self) -> bool:
        """Verify database reachability with a lightweight read query."""
        try:
            with closing(self._connect()) as conn:
                row = conn.execute("SELECT 1").fetchone()
            return row is not None
        except sqlite3.Error:
            return False

    def list_scenarios(self) -> list[SavedScenarioRecord]:
        """Return all saved synthetic scenarios ordered newest first."""
        with closing(self._connect()) as conn:
            rows = conn.execute(
                """
                SELECT id, name, description, config_json, created_at
                FROM saved_scenarios
                ORDER BY created_at DESC, rowid DESC
                """
            ).fetchall()
        return [self._row_to_record(row) for row in rows]

    def get_scenario(self, scenario_id: str) -> SavedScenarioRecord | None:
        """Fetch a single saved scenario by ID, or None if not found."""
        with closing(self._connect()) as conn:
            row = conn.execute(
                """
                SELECT id, name, description, config_json, created_at
                FROM saved_scenarios
                WHERE id = ?
                """,
                (scenario_id,),
            ).fetchone()
        return self._row_to_record(row) if row is not None else None

    def create_scenario(
        self,
        *,
        name: str,
        description: str,
        config: dict[str, Any],
    ) -> SavedScenarioRecord:
        """Validate and persist a new synthetic scenario configuration."""
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("Scenario name must not be empty.")
        clean_desc = description.strip()
        scenario_id = str(uuid4())
        created_at = datetime.now(tz=UTC).isoformat()
        config_json = json.dumps(config, separators=(",", ":"), sort_keys=True)

        with closing(self._connect()) as conn, conn:
            conn.execute(
                """
                INSERT INTO saved_scenarios (id, name, description, config_json, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (scenario_id, clean_name, clean_desc, config_json, created_at),
            )
        return SavedScenarioRecord(
            id=scenario_id,
            name=clean_name,
            description=clean_desc,
            config=config,
            created_at=created_at,
        )

    def delete_scenario(self, scenario_id: str) -> bool:
        """Delete a scenario by ID; returns True if a row was removed."""
        with closing(self._connect()) as conn, conn:
            cursor = conn.execute(
                "DELETE FROM saved_scenarios WHERE id = ?",
                (scenario_id,),
            )
            return cursor.rowcount > 0

    @staticmethod
    def _row_to_record(row: sqlite3.Row) -> SavedScenarioRecord:
        parsed: dict[str, Any] = json.loads(str(row["config_json"]))
        return SavedScenarioRecord(
            id=str(row["id"]),
            name=str(row["name"]),
            description=str(row["description"]),
            config=parsed,
            created_at=str(row["created_at"]),
        )
