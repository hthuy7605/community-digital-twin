"""FastAPI application factory and ASGI entrypoint for Community Digital Twin."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from community_twin.api.routes import router
from community_twin.config import Settings, load_settings
from community_twin.storage.repository import ScenarioRepository


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    resolved_settings = settings or load_settings()
    repo = ScenarioRepository(resolved_settings.database_path)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        repo.initialize()
        app.state.repo = repo
        app.state.settings = resolved_settings
        yield

    application = FastAPI(
        title="Community Digital Twin API",
        version="0.1.0",
        description=(
            "Educational synthetic community resource shortage simulation API. "
            "Outputs are stylized what-if explorations, not forecasts."
        ),
        lifespan=lifespan,
    )
    application.state.repo = repo
    application.state.settings = resolved_settings
    application.add_middleware(
        CORSMiddleware,
        allow_origins=resolved_settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type"],
    )
    application.include_router(router)
    return application


app = create_app()
