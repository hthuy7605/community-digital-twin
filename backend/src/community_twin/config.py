"""Environment-driven application configuration (no hardcoded secrets)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

DEFAULT_CORS_ORIGINS = "http://localhost:5173,http://localhost:3000"


def _load_local_env() -> None:
    """Load non-secret local defaults from .env if present (never overriding OS env)."""
    candidates = [
        Path.cwd() / ".env",
        Path(__file__).resolve().parents[3] / ".env",
    ]
    for env_path in candidates:
        if env_path.is_file():
            load_dotenv(env_path, override=False)


@dataclass(frozen=True, slots=True)
class Settings:
    """Runtime settings loaded from environment variables."""

    host: str
    port: int
    database_path: Path
    cors_origins: list[str]


def load_settings() -> Settings:
    """Load non-secret runtime settings from environment variables."""
    _load_local_env()
    host = os.environ.get("HOST", "0.0.0.0").strip() or "0.0.0.0"
    raw_port = os.environ.get("PORT", "8000").strip()
    try:
        port = int(raw_port)
    except ValueError as exc:
        raise ValueError(f"Invalid PORT value: {raw_port!r}") from exc

    default_db = (
        "/tmp/community_twin.db" if os.environ.get("VERCEL") else "./data/community_twin.db"
    )
    db_raw = os.environ.get("DATABASE_PATH", default_db).strip()
    database_path = Path(db_raw or default_db)

    origins_raw = os.environ.get("CORS_ORIGINS", DEFAULT_CORS_ORIGINS)
    cors_origins = [origin.strip() for origin in origins_raw.split(",") if origin.strip()]

    return Settings(
        host=host,
        port=port,
        database_path=database_path,
        cors_origins=cors_origins,
    )
