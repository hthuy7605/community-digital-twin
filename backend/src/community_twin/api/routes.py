"""FastAPI v1 routes for presets, Monte Carlo simulation, and saved scenarios."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, Response, status

from community_twin.api.schemas import (
    HealthResponse,
    SavedScenarioSchema,
    SaveScenarioRequest,
    ScenarioPresetSchema,
    SimulationRequest,
    SimulationResponse,
)
from community_twin.simulation.engine import run_simulation
from community_twin.simulation.presets import get_presets
from community_twin.storage.repository import ScenarioRepository

router = APIRouter(prefix="/api/v1", tags=["simulation"])


def _get_repo(request: Request) -> ScenarioRepository:
    repo: ScenarioRepository = request.app.state.repo
    return repo


@router.get("/health", response_model=HealthResponse)
def health_check(request: Request, response: Response) -> HealthResponse:
    """Verify service and SQLite scenario store health."""
    db_ok = _get_repo(request).ping()
    if not db_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return HealthResponse(
        status="ok" if db_ok else "degraded",
        database="ok" if db_ok else "error",
    )


@router.get("/presets", response_model=list[ScenarioPresetSchema])
def list_presets() -> list[ScenarioPresetSchema]:
    """Return the curated synthetic disruption presets."""
    return [ScenarioPresetSchema.from_domain(p) for p in get_presets()]


@router.post("/simulate", response_model=SimulationResponse)
def simulate(payload: SimulationRequest) -> SimulationResponse:
    """Run paired Baseline vs. Intervention Monte Carlo resource simulation."""
    result = run_simulation(payload.to_domain())
    return SimulationResponse.from_domain(result)


@router.get("/scenarios", response_model=list[SavedScenarioSchema])
def list_scenarios(request: Request) -> list[SavedScenarioSchema]:
    """List saved synthetic scenario configurations."""
    records = _get_repo(request).list_scenarios()
    return [SavedScenarioSchema.from_record(rec) for rec in records]


@router.post(
    "/scenarios",
    response_model=SavedScenarioSchema,
    status_code=status.HTTP_201_CREATED,
)
def create_scenario(
    payload: SaveScenarioRequest,
    request: Request,
) -> SavedScenarioSchema:
    """Persist a validated synthetic scenario configuration."""
    record = _get_repo(request).create_scenario(
        name=payload.name,
        description=payload.description,
        config=payload.config.model_dump(mode="json"),
    )
    return SavedScenarioSchema.from_record(record)


@router.delete(
    "/scenarios/{scenario_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_scenario(scenario_id: str, request: Request) -> Response:
    """Delete a saved scenario by ID or return 404 if not found."""
    deleted = _get_repo(request).delete_scenario(scenario_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Saved scenario not found.",
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
