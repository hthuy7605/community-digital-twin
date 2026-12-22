# Community Digital Twin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a reproducible, open-source educational resource-shortage simulator (Python FastAPI + NumPy Monte Carlo + SQLite + React/TypeScript/Plotly.js) that compares Baseline vs. Intervention scenarios with P10/P50/P90 uncertainty bands and explicit non-prediction documentation.

**Architecture:** A cleanly layered monorepo inside `D:\Claude\Codyza\Community Digital Twin` with a pure Python/NumPy simulation engine (`community_twin.simulation`) decoupled from SQLite scenario storage (`community_twin.storage`) and FastAPI HTTP contracts (`community_twin.api`), paired with a Vite + React 19 + TypeScript + Tailwind + `plotly.js-cartesian-dist-min` frontend and Docker Compose deployment.

**Tech Stack:** Python 3.11+ (`uv`, FastAPI, Pydantic v2, NumPy, stdlib `sqlite3`, `pytest`, `httpx`, `mypy --strict`, `ruff`), Node 22 + React 19 + TypeScript + Vite + Tailwind CSS + `plotly.js-cartesian-dist-min` + Vitest + React Testing Library, Docker + Nginx.

**Spec:** `docs/specs/2026-12-21-community-digital-twin-design.md`

## Global Constraints

- All UI copy, code, comments, API responses, `README.md`, and `ASSUMPTIONS.md` are in English.
- Zero PII collected, stored, or logged anywhere (synthetic community data only; no accounts, emails, names, or IPs).
- Zero hardcoded secrets; runtime settings come strictly from environment variables with `.env.example` committed and `.env` / `*.db` gitignored.
- Every simulation output and UI screen must frame results as educational *what-if* sensitivity explorations—never predictions or forecasts.
- Pure simulation core (`community_twin.simulation`) imports only Python stdlib + `numpy` and passes `mypy --strict` and `ruff check`.
- Baseline and Intervention simulations for a given request MUST reuse the exact same random draws (Common Random Numbers via `np.random.default_rng(seed)`).
- Parameter bounds enforced at API boundary: `population` `100..250_000`, `horizon_days` `7..60`, `trials` `50..1_000`, `uncertainty_pct` `0..50`, `severity_pct` `0..100`, `demand_surge_pct` `0..100`, `rationing_pct` `0..40`, `emergency_supply_pct` `0..100`, `extra_reserve_days` `0..14`, `aid_delay_days` `0..30`.

## Review Focus

- **Zero-baseline delta division:** When Baseline `total_unmet_demand_p50 == 0`, `unmet_demand_reduction_pct` must return `0.0` rather than raising `ZeroDivisionError` or emitting `NaN`/`Infinity` (pinned in Task 1).
- **Disruption window exceeding horizon:** When `start_day > horizon_days` or `start_day + duration_days > horizon_days`, disruption loss must slice cleanly within `1..horizon_days` without out-of-bounds indexing (pinned in Task 1).
- **Missing DB parent directories & blank scenario names:** Initializing SQLite at a nested nonexistent path must auto-create parent directories, and blank/whitespace-only scenario names must be rejected with HTTP 422 (pinned in Task 2 & Task 3).
- **Cross-resource isolation:** Changing disruption parameters on one resource (e.g., `power`) must not alter `water` or `food` series or KPIs (pinned in Task 1 & Task 3).
- **Out-of-order async requests & API outage in UI:** Rapid slider edits must abort or ignore stale in-flight `/simulate` requests via `AbortController`, and backend outages must display an actionable error banner without crashing the React tree (pinned in Task 4 & Task 5).

---

### Task 1: Backend Scaffold & Pure NumPy Simulation Engine

**Files:**
- Create: `.gitignore`
- Create: `.env.example`
- Create: `backend/pyproject.toml`
- Create: `backend/src/community_twin/__init__.py`
- Create: `backend/src/community_twin/py.typed`
- Create: `backend/src/community_twin/simulation/__init__.py`
- Create: `backend/src/community_twin/simulation/models.py`
- Create: `backend/src/community_twin/simulation/engine.py`
- Create: `backend/src/community_twin/simulation/presets.py`
- Test: `backend/tests/test_engine_behavior.py`

**Interfaces:**
- Consumes: Python stdlib + `numpy` only.
- Produces:
  - `ResourceKey = Literal["water", "food", "power"]`
  - Frozen dataclasses (`slots=True`): `ResourceSpec`, `DisruptionConfig`, `InterventionConfig`, `SimulationConfig`, `DailyBand`, `ResourceSeries`, `ResourceKpis`, `ResourceComparison`, `ScenarioOutcome`, `SimulationResult`, `ScenarioPreset`
  - `DEFAULT_RESOURCE_SPECS: dict[ResourceKey, ResourceSpec]`
  - `EDUCATIONAL_DISCLAIMER: str`
  - `MODEL_ASSUMPTIONS: tuple[str, ...]`
  - `run_simulation(config: SimulationConfig) -> SimulationResult`
  - `get_presets() -> list[ScenarioPreset]`

- [ ] **Step 1: Initialize backend project config and workspace hygiene files**

Create `.gitignore` (ignoring `.env`, `*.db`, `*.sqlite*`, `.venv/`, `__pycache__/`, `.pytest_cache/`, `.mypy_cache/`, `.ruff_cache/`, `frontend/node_modules/`, `frontend/dist/`), `.env.example` (defining `HOST=0.0.0.0`, `PORT=8000`, `DATABASE_PATH=./data/community_twin.db`, `CORS_ORIGINS=http://localhost:5173,http://localhost:3000`, `VITE_API_BASE_URL=http://localhost:8000/api/v1`), and `backend/pyproject.toml` using `src/` layout, `fastapi`, `uvicorn[standard]`, `pydantic>=2.8`, `numpy>=2.0`, and dev extras `pytest`, `httpx`, `mypy`, `ruff` plus strict `mypy` and `pytest` config (`--strict-markers --strict-config`). Create package markers `__init__.py` and `py.typed`.

- [ ] **Step 2: Install backend dependencies via `uv`**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin\backend"; uv sync --extra dev`
Expected: Virtual environment created and all runtime + dev dependencies resolved cleanly.

- [ ] **Step 3: Write failing behavioral & invariant tests in `backend/tests/test_engine_behavior.py`**

```python
import math
import pytest
from community_twin.simulation.engine import run_simulation
from community_twin.simulation.models import (
    DEFAULT_RESOURCE_SPECS,
    DisruptionConfig,
    InterventionConfig,
    SimulationConfig,
)
from community_twin.simulation.presets import get_presets


def _base_config(**overrides: object) -> SimulationConfig:
    defaults: dict[str, object] = {
        "population": 5000,
        "horizon_days": 30,
        "trials": 200,
        "seed": 42,
        "uncertainty_pct": 15.0,
        "disruptions": {
            "water": DisruptionConfig(start_day=4, duration_days=5, severity_pct=70.0, recovery_days=3, demand_surge_pct=10.0),
            "food": DisruptionConfig(start_day=4, duration_days=4, severity_pct=50.0, recovery_days=2, demand_surge_pct=0.0),
            "power": DisruptionConfig(start_day=4, duration_days=5, severity_pct=85.0, recovery_days=3, demand_surge_pct=15.0),
        },
        "intervention": InterventionConfig(
            extra_reserve_days=2.0,
            rationing_pct=20.0,
            emergency_supply_pct=35.0,
            aid_delay_days=2,
        ),
    }
    defaults.update(overrides)
    return SimulationConfig(**defaults)  # type: ignore[arg-type]


def test_determinism_identical_seed():
    cfg = _base_config(seed=123, trials=100)
    assert run_simulation(cfg) == run_simulation(cfg)


def test_invariants_bounds_and_percentile_ordering():
    res = run_simulation(_base_config())
    for outcome in (res.baseline, res.intervention):
        for rkey, rdata in outcome.resources.items():
            for day_band in rdata.gap:
                assert 0.0 <= day_band.p10 <= day_band.p50 <= day_band.p90
            for day_band in rdata.stock:
                assert 0.0 <= day_band.p10 <= day_band.p50 <= day_band.p90
            assert 0.0 <= rdata.kpis.stockout_probability_pct <= 100.0


def test_zero_uncertainty_collapses_percentiles_and_zero_disruption_has_zero_gap():
    no_disruption = {
        k: DisruptionConfig(start_day=5, duration_days=0, severity_pct=0.0, recovery_days=0, demand_surge_pct=0.0)
        for k in ("water", "food", "power")
    }
    cfg = _base_config(uncertainty_pct=0.0, disruptions=no_disruption)
    res = run_simulation(cfg)
    for rkey in ("water", "food", "power"):
        base_r = res.baseline.resources[rkey]
        assert base_r.kpis.total_unmet_demand_p50 == 0.0
        assert base_r.kpis.stockout_probability_pct == 0.0
        assert res.comparison[rkey].unmet_demand_reduction_pct == 0.0
        assert math.isfinite(res.comparison[rkey].unmet_demand_reduction_pct)
        for pt in base_r.stock:
            assert pt.p10 == pt.p50 == pt.p90


def test_complete_supply_cut_with_zero_reserve_matches_full_demand():
    spec = DEFAULT_RESOURCE_SPECS["water"]
    zero_reserve_specs = {
        **DEFAULT_RESOURCE_SPECS,
        "water": spec.__class__(
            key=spec.key,
            label=spec.label,
            unit=spec.unit,
            per_capita_demand=spec.per_capita_demand,
            supply_ratio=1.0,
            initial_reserve_days=0.0,
            max_capacity_days=5.0,
        ),
    }
    disruptions = {
        "water": DisruptionConfig(start_day=3, duration_days=4, severity_pct=100.0, recovery_days=0, demand_surge_pct=0.0),
        "food": DisruptionConfig(start_day=3, duration_days=0, severity_pct=0.0, recovery_days=0, demand_surge_pct=0.0),
        "power": DisruptionConfig(start_day=3, duration_days=0, severity_pct=0.0, recovery_days=0, demand_surge_pct=0.0),
    }
    cfg = _base_config(
        population=1000,
        horizon_days=10,
        trials=50,
        uncertainty_pct=0.0,
        disruptions=disruptions,
        intervention=InterventionConfig(),
        resource_specs=zero_reserve_specs,
    )
    res = run_simulation(cfg)
    expected_daily = 1000 * spec.per_capita_demand
    assert res.baseline.resources["water"].kpis.total_unmet_demand_p50 == pytest.approx(expected_daily * 4)


def test_monotonicity_higher_severity_and_intervention_benefit():
    mild = _base_config(
        disruptions={
            **_base_config().disruptions,
            "water": DisruptionConfig(start_day=4, duration_days=5, severity_pct=40.0, recovery_days=2, demand_surge_pct=0.0),
        }
    )
    severe = _base_config(
        disruptions={
            **_base_config().disruptions,
            "water": DisruptionConfig(start_day=4, duration_days=5, severity_pct=90.0, recovery_days=2, demand_surge_pct=0.0),
        }
    )
    res_mild = run_simulation(mild)
    res_severe = run_simulation(severe)
    assert res_severe.baseline.resources["water"].kpis.total_unmet_demand_p50 >= res_mild.baseline.resources["water"].kpis.total_unmet_demand_p50
    for rkey in ("water", "food", "power"):
        assert res_severe.intervention.resources[rkey].kpis.total_unmet_demand_p50 <= res_severe.baseline.resources[rkey].kpis.total_unmet_demand_p50


def test_disruption_beyond_horizon_and_cross_resource_isolation():
    cfg_a = _base_config(
        horizon_days=14,
        disruptions={
            "water": DisruptionConfig(start_day=20, duration_days=5, severity_pct=90.0, recovery_days=2, demand_surge_pct=0.0),
            "food": DisruptionConfig(start_day=4, duration_days=4, severity_pct=50.0, recovery_days=2, demand_surge_pct=0.0),
            "power": DisruptionConfig(start_day=4, duration_days=5, severity_pct=20.0, recovery_days=2, demand_surge_pct=0.0),
        },
    )
    cfg_b = _base_config(
        horizon_days=14,
        disruptions={
            **cfg_a.disruptions,
            "power": DisruptionConfig(start_day=4, duration_days=5, severity_pct=95.0, recovery_days=2, demand_surge_pct=0.0),
        },
    )
    res_a = run_simulation(cfg_a)
    res_b = run_simulation(cfg_b)
    assert len(res_a.baseline.resources["water"].gap) == 14
    assert res_a.baseline.resources["food"] == res_b.baseline.resources["food"]
    assert res_a.baseline.resources["water"] == res_b.baseline.resources["water"]


def test_presets_returns_four_valid_runnable_presets():
    presets = get_presets()
    assert len(presets) == 4
    assert {p.id for p in presets} == {
        "coastal-storm",
        "prolonged-drought",
        "supply-chain-freeze",
        "multi-hazard-surge",
    }
    for preset in presets:
        result = run_simulation(preset.config)
        assert "not" in result.disclaimer.lower()
```

- [ ] **Step 4: Run tests to verify failure**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin\backend"; uv run pytest tests/test_engine_behavior.py -v`
Expected: FAIL with `ModuleNotFoundError` for `community_twin.simulation.engine`.

- [ ] **Step 5: Implement `models.py`, `engine.py`, and `presets.py`**

Implement:
- `simulation/models.py`: All frozen `@dataclass(frozen=True, slots=True)` types from the Interfaces block, `DEFAULT_RESOURCE_SPECS` matching Spec Section 3.1 exact values (`water`: 15.0 L, ratio 1.05, reserve 3.0d, cap 5.0d; `food`: 2.5 Meals, ratio 1.05, reserve 5.0d, cap 10.0d; `power`: 3.0 kWh, ratio 1.05, reserve 2.0d, cap 4.0d), `EDUCATIONAL_DISCLAIMER`, and `MODEL_ASSUMPTIONS`.
- `simulation/engine.py`: `run_simulation(config: SimulationConfig) -> SimulationResult` implementing Spec Section 3.2 vectorized stock-and-flow equations with per-resource deterministic child seeds derived from `config.seed` (guaranteeing cross-resource isolation AND Common Random Numbers between Baseline and Intervention), clipping disruption windows safely to `[0, horizon_days)`, and returning `0.0` for `unmet_demand_reduction_pct` when Baseline P50 unmet demand is `0.0`.
- `simulation/presets.py`: `get_presets() -> list[ScenarioPreset]` returning the 4 presets from Spec Section 4.

- [ ] **Step 6: Run tests, mypy, and ruff**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin\backend"; uv run pytest tests/test_engine_behavior.py -v; uv run mypy src/community_twin/simulation; uv run ruff check src tests`
Expected: All tests PASS, `mypy` 0 errors, `ruff` 0 errors.

- [ ] **Step 7: Commit Task 1**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin"; git add .gitignore .env.example backend/pyproject.toml backend/uv.lock backend/src backend/tests/test_engine_behavior.py; git commit -m "feat(sim): add NumPy Monte Carlo resource simulation engine and presets"`

---

### Task 2: Env Configuration & SQLite Scenario Repository

**Files:**
- Create: `backend/src/community_twin/config.py`
- Create: `backend/src/community_twin/storage/__init__.py`
- Create: `backend/src/community_twin/storage/repository.py`
- Test: `backend/tests/test_repository.py`

**Interfaces:**
- Consumes: `SimulationConfig` (for JSON serialization/deserialization helpers or raw validated dict payload).
- Produces:
  - `Settings` dataclass + `load_settings() -> Settings` (`host: str`, `port: int`, `database_path: Path`, `cors_origins: list[str]`)
  - `SavedScenarioRecord` frozen dataclass (`id: str`, `name: str`, `description: str`, `config: dict[str, Any]`, `created_at: str`)
  - `ScenarioRepository(db_path: Path)` with methods:
    - `initialize() -> None`
    - `ping() -> bool`
    - `list_scenarios() -> list[SavedScenarioRecord]`
    - `get_scenario(scenario_id: str) -> SavedScenarioRecord | None`
    - `create_scenario(name: str, description: str, config: dict[str, Any]) -> SavedScenarioRecord`
    - `delete_scenario(scenario_id: str) -> bool`

- [ ] **Step 1: Write failing repository & config tests in `backend/tests/test_repository.py`**

```python
from pathlib import Path
import pytest
from community_twin.config import load_settings
from community_twin.storage.repository import ScenarioRepository


def test_load_settings_reads_env(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    db_file = tmp_path / "nested" / "twin.db"
    monkeypatch.setenv("DATABASE_PATH", str(db_file))
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:3000")
    settings = load_settings()
    assert settings.database_path == db_file
    assert settings.cors_origins == ["http://localhost:5173", "http://127.0.0.1:3000"]


def test_repository_creates_parent_dirs_and_crud_roundtrip(tmp_path: Path):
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

    fetched = repo.get_scenario(created.id)
    assert fetched == created
    assert len(repo.list_scenarios()) == 1

    assert repo.delete_scenario(created.id) is True
    assert repo.delete_scenario(created.id) is False
    assert repo.get_scenario(created.id) is None


def test_repository_rejects_blank_name(tmp_path: Path):
    repo = ScenarioRepository(tmp_path / "scenarios.db")
    repo.initialize()
    with pytest.raises(ValueError):
        repo.create_scenario(name="   ", description="", config={"population": 5000})
```

- [ ] **Step 2: Run test to verify failure**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin\backend"; uv run pytest tests/test_repository.py -v`
Expected: FAIL with `ModuleNotFoundError`.

- [ ] **Step 3: Implement `config.py` and `storage/repository.py`**

- `config.py`: Read `HOST` (default `"0.0.0.0"`), `PORT` (default `8000`), `DATABASE_PATH` (default `"./data/community_twin.db"`), `CORS_ORIGINS` (default `"http://localhost:5173,http://localhost:3000"`). Never store or print secrets.
- `storage/repository.py`: Use `sqlite3` with `pathlib.Path`, create parent directory on `initialize()`, execute schema from Spec Section 5.2, strip and validate non-empty `name`, generate UUID4 `id` and ISO-8601 UTC `created_at`, use `?` placeholders in every query, sort `list_scenarios()` by `created_at DESC`.

- [ ] **Step 4: Run tests, mypy, and ruff**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin\backend"; uv run pytest tests/test_repository.py -v; uv run mypy src/community_twin; uv run ruff check src tests`
Expected: All PASS.

- [ ] **Step 5: Commit Task 2**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin"; git add backend/src/community_twin/config.py backend/src/community_twin/storage backend/tests/test_repository.py; git commit -m "feat(storage): add env settings and SQLite synthetic scenario repository"`

---

### Task 3: FastAPI REST API & Pydantic Contracts

**Files:**
- Create: `backend/src/community_twin/api/__init__.py`
- Create: `backend/src/community_twin/api/schemas.py`
- Create: `backend/src/community_twin/api/routes.py`
- Create: `backend/src/community_twin/main.py`
- Test: `backend/tests/test_api.py`

**Interfaces:**
- Consumes: `run_simulation`, `get_presets`, `SimulationConfig`, `ScenarioRepository`, `Settings`, `load_settings`.
- Produces:
  - `create_app(settings: Settings | None = None) -> FastAPI`
  - `app: FastAPI` (module-level ASGI entrypoint for `uvicorn community_twin.main:app`)
  - Endpoints under `/api/v1`:
    - `GET /api/v1/health`
    - `GET /api/v1/presets`
    - `POST /api/v1/simulate`
    - `GET /api/v1/scenarios`
    - `POST /api/v1/scenarios`
    - `DELETE /api/v1/scenarios/{scenario_id}`

- [ ] **Step 1: Write failing API tests in `backend/tests/test_api.py`**

```python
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


def test_health_and_presets(tmp_path: Path):
    with _make_client(tmp_path) as client:
        health = client.get("/api/v1/health")
        assert health.status_code == 200
        assert health.json() == {"status": "ok", "database": "ok"}

        presets = client.get("/api/v1/presets")
        assert presets.status_code == 200
        data = presets.json()
        assert len(data) == 4
        assert data[0]["id"] == "coastal-storm"


def test_simulate_valid_and_out_of_bounds_rejected(tmp_path: Path):
    with _make_client(tmp_path) as client:
        preset_cfg = client.get("/api/v1/presets").json()[0]["config"]
        resp = client.post("/api/v1/simulate", json=preset_cfg)
        assert resp.status_code == 200
        body = resp.json()
        assert set(body["baseline"]["resources"].keys()) == {"water", "food", "power"}
        assert "not" in body["disclaimer"].lower()
        assert len(body["assumptions"]) >= 4

        bad_cfg = {**preset_cfg, "population": -50}
        assert client.post("/api/v1/simulate", json=bad_cfg).status_code == 422

        bad_trials = {**preset_cfg, "trials": 5000}
        assert client.post("/api/v1/simulate", json=bad_trials).status_code == 422


def test_scenarios_crud_lifecycle_and_validation(tmp_path: Path):
    with _make_client(tmp_path) as client:
        preset_cfg = client.get("/api/v1/presets").json()[0]["config"]

        blank = client.post("/api/v1/scenarios", json={"name": "   ", "description": "", "config": preset_cfg})
        assert blank.status_code == 422

        created = client.post(
            "/api/v1/scenarios",
            json={"name": "My Drought Drill", "description": "Testing water reserves", "config": preset_cfg},
        )
        assert created.status_code == 201
        scenario_id = created.json()["id"]

        listed = client.get("/api/v1/scenarios").json()
        assert any(item["id"] == scenario_id for item in listed)

        assert client.delete(f"/api/v1/scenarios/{scenario_id}").status_code == 204
        assert client.delete(f"/api/v1/scenarios/{scenario_id}").status_code == 404
```

- [ ] **Step 2: Run test to verify failure**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin\backend"; uv run pytest tests/test_api.py -v`
Expected: FAIL with `ModuleNotFoundError`.

- [ ] **Step 3: Implement `api/schemas.py`, `api/routes.py`, and `main.py`**

- `api/schemas.py`: Strict Pydantic v2 models enforcing every numeric range in Global Constraints, trimming and rejecting blank `name` on `SaveScenarioRequest` (`min_length=1, max_length=100`), and converting cleanly to/from `SimulationConfig` and `SimulationResult`.
- `api/routes.py`: Router mounted at `/api/v1` with dependency injection of `ScenarioRepository` via `request.app.state.repo`. Returns `201` on scenario creation, `204` on delete, `404` when scenario ID is missing.
- `main.py`: `create_app(settings)` with FastAPI `lifespan` initializing `ScenarioRepository`, configuring `CORSMiddleware` from `settings.cors_origins`, and attaching the router.

- [ ] **Step 4: Run full backend test suite, mypy, and ruff**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin\backend"; uv run pytest -v; uv run mypy src/community_twin; uv run ruff check src tests`
Expected: All backend tests PASS, `mypy` 0 errors, `ruff` 0 errors.

- [ ] **Step 5: Commit Task 3**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin"; git add backend/src/community_twin/api backend/src/community_twin/main.py backend/tests/test_api.py; git commit -m "feat(api): add FastAPI v1 routes, Pydantic validation, and scenario CRUD"`

---

### Task 4: Frontend Scaffold, Typed API Client & Base Components

**Files:**
- Create: `frontend/package.json`
- Create: `frontend/tsconfig.json`
- Create: `frontend/vite.config.ts`
- Create: `frontend/index.html`
- Create: `frontend/src/index.css`
- Create: `frontend/src/main.tsx`
- Create: `frontend/src/types/simulation.ts`
- Create: `frontend/src/api/client.ts`
- Create: `frontend/src/components/DisclaimerBanner.tsx`
- Create: `frontend/src/components/AssumptionsPanel.tsx`
- Create: `frontend/src/components/PlotlyChart.tsx`
- Test: `frontend/src/tests/setup.ts`
- Test: `frontend/src/tests/baseComponents.test.tsx`

**Interfaces:**
- Consumes: Backend `/api/v1` REST contract from Task 3.
- Produces:
  - TypeScript interfaces in `src/types/simulation.ts` matching `api/schemas.py` 1:1 (`ResourceKey`, `SimulationConfig`, `SimulationResponse`, `ScenarioPreset`, `SavedScenario`, `ResourceOutcome`, `ResourceComparison`, `DailyBand`).
  - API functions in `src/api/client.ts`: `fetchPresets(signal?)`, `runSimulationApi(config, signal?)`, `fetchSavedScenarios(signal?)`, `saveScenarioApi(payload)`, `deleteScenarioApi(id)`.
  - Components: `DisclaimerBanner`, `AssumptionsPanel`, `PlotlyChart` (`data`, `layout`, `config?`, `className?`, `ariaLabel`).

- [ ] **Step 1: Scaffold Vite + React 19 + TypeScript + Tailwind v4 + Plotly + Vitest in `frontend/`**

Create `frontend/package.json` (with `react`, `react-dom`, `plotly.js-cartesian-dist-min`, `lucide-react`, plus devDeps `vite`, `@vitejs/plugin-react`, `typescript`, `tailwindcss`, `@tailwindcss/vite`, `@types/react`, `@types/react-dom`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`), `tsconfig.json`, `vite.config.ts` (including `/api` dev proxy to `http://localhost:8000` and Vitest `jsdom` config), `index.html`, and `src/index.css`. Install dependencies with `npm install`.

- [ ] **Step 2: Write failing tests in `frontend/src/tests/baseComponents.test.tsx`**

Verify:
1. `DisclaimerBanner` renders explicit educational & non-prediction text (contains `"Educational Simulation"` and `"not"` + `"prediction"` or `"forecast"`).
2. `AssumptionsPanel` renders all provided assumption bullets and explicit limitations list.
3. `client.ts` throws a clean `Error` with a readable message when `fetch` returns a non-OK HTTP status (e.g., 500 or 422), and passes `AbortSignal` through on `runSimulationApi`.

- [ ] **Step 3: Run tests to verify failure**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin\frontend"; npx vitest run src/tests/baseComponents.test.tsx`
Expected: FAIL (modules do not exist yet).

- [ ] **Step 4: Implement `types/simulation.ts`, `api/client.ts`, `DisclaimerBanner.tsx`, `AssumptionsPanel.tsx`, and `PlotlyChart.tsx`**

- `api/client.ts`: Read `import.meta.env.VITE_API_BASE_URL || "/api/v1"`. Parse JSON errors cleanly; propagate `AbortSignal`.
- `PlotlyChart.tsx`: Wrap `plotly.js-cartesian-dist-min` using `Plotly.react` inside `useEffect`, attach a `ResizeObserver` calling `Plotly.Plots.resize`, and call `Plotly.purge` + `observer.disconnect()` in cleanup. Add minimal ambient type declaration `src/types/plotly.d.ts` so `tsc --noEmit` is completely strict and clean.
- `DisclaimerBanner.tsx` & `AssumptionsPanel.tsx`: Clean civic/analytical styling with accessible semantic landmarks.

- [ ] **Step 5: Run Vitest and TypeScript typecheck**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin\frontend"; npx vitest run src/tests/baseComponents.test.tsx; npx tsc --noEmit`
Expected: All tests PASS, `tsc` 0 errors.

- [ ] **Step 6: Commit Task 4**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin"; git add frontend; git commit -m "feat(frontend): scaffold React/Vite app, API client, and Plotly wrapper"`

---

### Task 5: Interactive Control Panel, KPI Cards, Plotly Charts & Main App

**Files:**
- Create: `frontend/src/components/ControlPanel.tsx`
- Create: `frontend/src/components/KpiGrid.tsx`
- Create: `frontend/src/components/GapUncertaintyChart.tsx`
- Create: `frontend/src/components/InventoryChart.tsx`
- Create: `frontend/src/App.tsx`
- Test: `frontend/src/tests/App.test.tsx`

**Interfaces:**
- Consumes: `types/simulation.ts`, `api/client.ts`, `DisclaimerBanner`, `AssumptionsPanel`, `PlotlyChart`.
- Produces: Complete interactive SPA in `App.tsx` with preset loading, SQLite saved scenarios drawer/section (save/load/delete), parameter controls with `AbortController`-protected simulation calls, 3 resource tabs (`water`, `food`, `power`) with shortage status badges, 4 Baseline-vs-Intervention KPI cards, and 2 Plotly fan charts (Shortage Gap `P10–P90`/`P50` and Reserve Inventory `P10–P90`/`P50` with Disruption Window shading).

- [ ] **Step 1: Write failing integration tests in `frontend/src/tests/App.test.tsx`**

Mock `api/client.ts` and `PlotlyChart` (lightweight test double rendering `data-testid` / `aria-label` + trace count) and assert:
1. Initial mount loads presets + saved scenarios, runs simulation, displays `DisclaimerBanner`, and renders Baseline vs. Intervention KPI cards.
2. Switching resource tabs (`Potable Water` → `Backup Power`) updates the displayed resource heading/unit and chart traces.
3. Adjusting a parameter and clicking `"Run Simulation"` (or changing preset) triggers `runSimulationApi` with updated config and updates KPIs.
4. Saving a custom scenario calls `saveScenarioApi` and renders the saved item; clicking delete calls `deleteScenarioApi`.
5. When `runSimulationApi` rejects, an accessible error alert (`role="alert"`) appears and the app remains usable with a retry action.

- [ ] **Step 2: Run test to verify failure**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin\frontend"; npx vitest run src/tests/App.test.tsx`
Expected: FAIL (`App` not implemented).

- [ ] **Step 3: Implement `ControlPanel.tsx`, `KpiGrid.tsx`, `GapUncertaintyChart.tsx`, `InventoryChart.tsx`, and `App.tsx`**

- Use warm off-white canvas (`#F8FAFC`), crisp white bordered panels, and color-blind-safe chart colors: Baseline in Coral/Amber (`#DC2626` line, `rgba(220,38,38,0.14)` `P10–P90` fill), Intervention in Teal (`#0D9488` line, `rgba(13,148,136,0.16)` `P10–P90` fill), Disruption Window vertical band (`rgba(245,158,11,0.10)`).
- In `App.tsx`, hold an `AbortController` ref per simulation call so rapid changes abort previous in-flight requests cleanly and ignore `AbortError`.
- Provide an inline Save Scenario form (Name + Description, synthetic-only hint) and Saved Scenarios list with Load and Delete buttons.

- [ ] **Step 4: Run Vitest, TypeScript check, and Vite production build**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin\frontend"; npx vitest run; npx tsc --noEmit; npm run build`
Expected: All tests PASS, `tsc` 0 errors, `dist/` built cleanly.

- [ ] **Step 5: Commit Task 5**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin"; git add frontend/src; git commit -m "feat(frontend): add interactive scenario controls, KPIs, and Plotly uncertainty charts"`

---

### Task 6: Docker Packaging, Documentation (`ASSUMPTIONS.md`, `README.md`) & End-to-End Verification

**Files:**
- Create: `backend/Dockerfile`
- Create: `frontend/Dockerfile`
- Create: `frontend/nginx.conf`
- Create: `docker-compose.yml`
- Create: `ASSUMPTIONS.md`
- Create: `README.md`

**Interfaces:**
- Consumes: Complete `backend/` and `frontend/` applications from Tasks 1–5.
- Produces:
  - One-command reproducible stack (`docker compose up --build`) serving UI at `http://localhost:3000` with Nginx proxying `/api/` to FastAPI (`http://backend:8000`) and persisting SQLite in a named Docker volume.
  - Transparent `ASSUMPTIONS.md` documenting equations, synthetic baseline values, Monte Carlo CRN methodology, and educational non-prediction scope.
  - Portfolio-grade `README.md` with architecture diagram, screenshots/overview, Docker + manual local setup instructions, API summary, test commands, privacy/secrets posture, and explicit **Limitations & Future Work** section.

- [ ] **Step 1: Create Dockerfiles, `nginx.conf`, and `docker-compose.yml`**

- `backend/Dockerfile`: Python 3.12-slim + `uv`, installs locked dependencies, runs non-root user, exposes 8000, runs `uvicorn community_twin.main:app --host 0.0.0.0 --port 8000`.
- `frontend/Dockerfile`: Multi-stage Node 22 build → `nginx:alpine` serving `/usr/share/nginx/html` with `nginx.conf` proxying `/api/` to `http://backend:8000`.
- `docker-compose.yml`: Connects `backend` and `frontend`, passes env vars from `.env` (with safe non-secret defaults), mounts named volume `twin_data:/app/data`.

- [ ] **Step 2: Write `ASSUMPTIONS.md` and `README.md`**

Ensure both files explicitly document:
- All mathematical equations and default per-capita synthetic assumptions.
- Clear educational non-prediction disclaimer.
- Exact local setup steps (Docker Compose AND manual backend + frontend).
- Exact commands to run backend + frontend test suites and static checks.
- Explicit **Limitations** section (no spatial/household heterogeneity, no behavioral panic hoarding, no cross-resource cascading power→water coupling in v1, synthetic parameters only, no live feeds).
- Privacy & secrets guarantees (zero PII, zero hardcoded secrets).

- [ ] **Step 3: Run full verification suite**

Run all checks:
1. Backend tests + lint + typecheck: `uv run pytest -v`, `uv run mypy src/community_twin`, `uv run ruff check src tests`
2. Frontend tests + typecheck + build: `npx vitest run`, `npx tsc --noEmit`, `npm run build`
3. Live end-to-end smoke probe: start FastAPI locally in same command and probe `/api/v1/health`, `/api/v1/presets`, and `POST /api/v1/simulate`.
4. Secret hygiene check: inspect `git status` and scan tracked files to confirm no `.env`, no `.db`, and no hardcoded credentials.
5. Docker build verification (if Docker daemon is running): `docker compose config` and `docker compose build`.

- [ ] **Step 4: Commit Task 6**

Run: `Set-Location "D:\Claude\Codyza\Community Digital Twin"; git add backend/Dockerfile frontend/Dockerfile frontend/nginx.conf docker-compose.yml ASSUMPTIONS.md README.md; git commit -m "chore: add Docker Compose setup, model assumptions, and README"`
