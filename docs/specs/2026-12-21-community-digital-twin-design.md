# Community Digital Twin — Design Specification

**Date:** 2026-12-21  
**Project:** Community Digital Twin (Educational Resource Shortage Simulation)  
**Target Directory:** `D:\Claude\Codyza\Community Digital Twin`  
**Purpose:** Portfolio / Technical Assessment — open-source, reproducible educational simulation for exploring community resource disruption scenarios.

---

## 1. Goals & Non-Goals

### Goals
- Model daily demand, storage capacity, replenishment, and supply disruptions across three essential synthetic community resources (**Potable Water**, **Emergency Food**, **Backup Power**).
- Quantify uncertainty over time via seeded Monte Carlo simulation (`P10`, `P50`, `P90` bands) using Common Random Numbers (CRN) so Baseline vs. Intervention comparisons are strictly apples-to-apples.
- Provide an interactive React + Plotly.js interface to configure disruption and intervention parameters, compare scenarios side-by-side, inspect uncertainty bands, and persist named synthetic scenarios in SQLite.
- Make modeling assumptions, simplifications, and limitations transparent in both documentation and UI, explicitly framing all outputs as educational *what-if* sensitivity explorations rather than predictions or forecasts.
- Ship with automated behavioral/invariant tests, API/persistence tests, frontend tests, zero PII collection, zero hardcoded secrets, and one-command local reproducibility (`docker compose up` and manual setup).

### Non-Goals (Out of Scope for v1)
- User authentication, accounts, or multi-tenant permissions (synthetic-only data; zero PII).
- Real-world GIS/spatial routing, household-level agent simulation, or live weather/utility feeds.
- Real-world forecasting, emergency dispatch guidance, or operational decision guarantees.

---

## 2. System Architecture

```text
Community Digital Twin/
├── backend/
│   ├── pyproject.toml
│   ├── Dockerfile
│   ├── src/
│   │   └── community_twin/
│   │       ├── __init__.py
│   │       ├── py.typed
│   │       ├── config.py              # Env-driven settings (DATABASE_PATH, CORS_ORIGINS, etc.)
│   │       ├── main.py                # FastAPI app factory, lifespan, CORS, router mount
│   │       ├── simulation/
│   │       │   ├── __init__.py
│   │       │   ├── models.py          # Frozen dataclasses / domain types
│   │       │   ├── engine.py          # Vectorized NumPy Monte Carlo stock-and-flow engine
│   │       │   └── presets.py         # 4 curated synthetic disruption presets
│   │       ├── storage/
│   │       │   ├── __init__.py
│   │       │   └── repository.py      # SQLite scenario persistence (stdlib sqlite3)
│   │       └── api/
│   │           ├── __init__.py
│   │           ├── schemas.py         # Pydantic v2 request/response contracts
│   │           └── routes.py          # /api/v1 endpoints
│   └── tests/
│       ├── test_engine_behavior.py    # Invariants, monotonicity, determinism, edge cases
│       ├── test_api.py                # FastAPI validation, simulate, presets, error handling
│       └── test_repository.py         # SQLite CRUD on temporary DBs
├── frontend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── Dockerfile
│   ├── nginx.conf                     # Serves static bundle & proxies /api to backend
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── api/client.ts              # Typed fetch client for /api/v1
│       ├── types/simulation.ts        # Shared TypeScript interfaces
│       ├── components/
│       │   ├── DisclaimerBanner.tsx   # Persistent educational non-prediction notice
│       │   ├── ControlPanel.tsx       # Presets, custom scenario save/load, sliders
│       │   ├── KpiGrid.tsx            # Baseline vs. Intervention delta cards
│       │   ├── PlotlyChart.tsx        # React 19 wrapper around plotly.js-cartesian-dist-min
│       │   ├── GapUncertaintyChart.tsx
│       │   ├── InventoryChart.tsx
│       │   └── AssumptionsPanel.tsx   # Explicit model equations, assumptions & limitations
│       └── tests/
│           └── App.test.tsx           # Vitest + React Testing Library core UI tests
├── docs/
│   └── specs/
│       └── 2026-12-21-community-digital-twin-design.md
├── docker-compose.yml
├── .env.example
├── .gitignore
├── ASSUMPTIONS.md
└── README.md
```

### Key Architectural Boundaries
1. **Pure Simulation Core (`community_twin.simulation`):** Depends only on Python stdlib + `numpy`. Zero imports from FastAPI, Pydantic, or `sqlite3`. Every public function is strictly typed (`mypy --strict`).
2. **Thin Storage Layer (`community_twin.storage`):** Uses stdlib `sqlite3` with parameterized SQL queries exclusively. Stores only synthetic scenario configurations—never personal identifiers.
3. **Validated API Boundary (`community_twin.api`):** Pydantic v2 validates all numeric ranges (e.g., `population` 100–250,000; `horizon_days` 7–60; `trials` 50–1,000; percentages 0–100) and converts domain outputs to JSON.
4. **React + Plotly.js UI (`frontend/`):** Uses `plotly.js-cartesian-dist-min` wrapped in a dedicated `PlotlyChart` component (`Plotly.react` + `ResizeObserver` cleanup) to deliver interactive pan/zoom/hover/PNG export with zero React 19 peer-dependency conflicts.

---

## 3. Simulation Model Specification

### 3.1 Synthetic Resources & Default Per-Capita Baselines
Default synthetic town: `population = 5,000`, `horizon_days = 30`, `trials = 300`, `seed = 42`.

| Resource Key | Display Name | Unit | Default Daily Demand / Person | Default Supply Ratio (vs. Demand) | Default Initial Reserve (Days of Demand) | Default Max Storage Capacity (Days of Demand) |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: |
| `water` | Potable Water | `Liters` | `15.0` | `1.05` | `3.0` | `5.0` |
| `food` | Emergency Food | `Meals` | `2.5` | `1.05` | `5.0` | `10.0` |
| `power` | Backup Power | `kWh` | `3.0` | `1.05` | `2.0` | `4.0` |

*Each resource's base daily demand is `base_demand = population * per_capita_demand`, base daily supply is `base_supply = base_demand * supply_ratio`, initial reserve is `initial_stock = base_demand * initial_reserve_days`, and storage cap is `max_capacity = base_demand * max_capacity_days`.*

### 3.2 Stochastic Daily Stock-and-Flow Equations
For each resource `r`, across `N` Monte Carlo trials and days `t = 1..H` (indexed `0..H-1`), using `rng = np.random.default_rng(seed)`:

1. **Common Random Numbers (CRN):** Draw stochastic noise arrays once per resource and reuse the exact same draws for both `Baseline` and `Intervention`:
   - Demand noise: `eps_d[n, t] = clip(Normal(1.0, uncertainty_pct / 100), 0.5, 1.5)`
   - Supply noise: `eps_s[n, t] = clip(Normal(1.0, (uncertainty_pct / 100) * 0.75), 0.5, 1.5)`
   - Disruption duration jitter: `dur_eff[n] = max(1, round(duration_days + Normal(0, max(0.5, duration_days * (uncertainty_pct / 100)))))` when `duration_days > 0` and `severity_pct > 0` (else `0`).
   - Disruption severity jitter: `sev_eff[n] = clip((severity_pct / 100) * Normal(1.0, (uncertainty_pct / 100) * 0.5), 0.0, 1.0)`.
   - When `uncertainty_pct == 0`: all noise factors equal `1.0` and jitter equals `0` (purely deterministic mode).

2. **Disruption Factor `disruption_loss[n, t]` in `[0, 1]`:**
   - Before `start_day`: `0.0`.
   - During `[start_day, start_day + dur_eff[n])`: `sev_eff[n]`.
   - During linear recovery `[start_day + dur_eff[n], start_day + dur_eff[n] + recovery_days)`: linearly ramps down from `sev_eff[n]` toward `0.0`.
   - After recovery: `0.0`.

3. **Demand Surge During Disruption:**
   - While `disruption_loss[n, t] > 0`, demand multiplies by `(1 + demand_surge_pct / 100)`.

4. **Intervention Levers (Zeroed in Baseline, Configurable in Intervention):**
   - **Pre-positioned Reserve (`extra_reserve_days`):** Adds `extra_reserve_days * base_demand` to initial stock (also raises effective storage cap if needed so added emergency reserves fit: `effective_cap = max(max_capacity, initial_stock_with_extra)`).
   - **Demand Rationing (`rationing_pct`, 0–40%):** Reduces daily demand by `rationing_pct / 100` on days when `disruption_loss[n, t] > 0` OR current stock `< 1.5 * base_demand`.
   - **Emergency Aid Supply (`emergency_supply_pct`, 0–100%, after `aid_delay_days`):** On days `t >= start_day + aid_delay_days` while `disruption_loss[n, t] > 0`, adds `(emergency_supply_pct / 100) * base_demand` to daily inflow.

5. **Daily Conservation Update (per trial `n`, sequentially over `t = 0..H-1`):**
   - `supply[n, t] = base_supply * (1.0 - disruption_loss[n, t]) * eps_s[n, t] + aid[n, t]`
   - `available[n, t] = stock_prev[n] + max(0.0, supply[n, t])`
   - `served[n, t] = min(demand[n, t], available[n, t])`
   - `gap[n, t] = max(0.0, demand[n, t] - available[n, t])`
   - `stock[n, t] = min(effective_cap, max(0.0, available[n, t] - demand[n, t]))`

### 3.3 Aggregated Outputs & KPIs
For each resource and scenario (`baseline` & `intervention`):
- **Daily Time Series (`day = 1..H`):** `p10`, `p50`, `p90` for `gap`, `stock`, `demand`, and `supply`.
- **Summary KPIs:**
  - `total_unmet_demand_p50` & `total_unmet_demand_p90` (total cumulative gap over horizon)
  - `peak_daily_gap_p50` & `peak_daily_gap_p90`
  - `expected_shortage_days` (mean number of days with `gap > 0`)
  - `stockout_probability_pct` (% of Monte Carlo trials with at least one day of `gap > 0`)
- **Comparison Deltas (`intervention` vs `baseline`):**
  - `unmet_demand_reduction_pct`
  - `shortage_days_saved`
  - `stockout_probability_delta_pct`

---

## 4. Curated Synthetic Presets

1. **`coastal-storm` — Coastal Storm & Grid Outage:** Severe power disruption (85%, 5 days) + water pumping loss (65%, 4 days) + moderate food transit delay (40%, 3 days), starting Day 4. Default intervention: +2 reserve days, 20% rationing, 35% emergency aid after 2-day delay.
2. **`prolonged-drought` — Prolonged Drought & Water Main Stress:** Sustained 55% water supply drop for 14 days with 5-day recovery and +15% heatwave demand surge, starting Day 3.
3. **`supply-chain-freeze` — Regional Winter Supply Chain Freeze:** Food supply cut 70% for 7 days and backup power fuel cut 50% for 6 days starting Day 5.
4. **`multi-hazard-surge` — Multi-Hazard Peak Demand Surge:** Simultaneous 50–60% supply reduction across all three resources for 6 days plus +25% demand surge starting Day 6.

---

## 5. API & Storage Specification

### 5.1 REST Endpoints (`/api/v1`)
- `GET /api/v1/health` → `{ "status": "ok", "database": "ok" }`
- `GET /api/v1/presets` → list of 4 `ScenarioPreset` objects
- `POST /api/v1/simulate` → accepts `SimulationRequest`, returns `SimulationResponse` (with `baseline`, `intervention`, `comparison`, `disruption_window`, `assumptions`, `disclaimer`)
- `GET /api/v1/scenarios` → list saved synthetic scenarios (newest first)
- `POST /api/v1/scenarios` → validates & saves a named synthetic scenario, returns `201 Created` with generated UUID
- `DELETE /api/v1/scenarios/{scenario_id}` → deletes scenario (`204 No Content`, or `404 Not Found`)

### 5.2 SQLite Schema
```sql
CREATE TABLE IF NOT EXISTS saved_scenarios (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    config_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);
```
- Path configured via `DATABASE_PATH` environment variable (default `./data/community_twin.db`).
- Parent directory created automatically on startup.
- All queries parameterized (`?` placeholders); `name` and `description` validated for length/non-emptiness.

### 5.3 Privacy & Secrets Hygiene
- Zero PII fields anywhere in schemas, database, or logs (no user names, emails, addresses, phone numbers, or IP logging).
- Configuration loaded strictly via environment variables (`HOST`, `PORT`, `DATABASE_PATH`, `CORS_ORIGINS`, `VITE_API_BASE_URL`).
- `.env.example` committed with safe non-secret defaults; `.env` and `*.db` files excluded via `.gitignore`.

---

## 6. Frontend UX & Visualization Design

### Layout & Aesthetic Direction
- **Theme:** Clean civic/analytical light interface (warm off-white canvas `#F8FAFC`, crisp white cards with subtle borders, slate typography, high-contrast color-blind-friendly chart encodings: **Amber/Coral** `#DC2626` / `#EA580C` for Baseline vs. **Teal/Emerald** `#0D9488` for Intervention).
- **Persistent Educational Disclaimer Banner:** Always visible at the top—explicitly states synthetic data, what-if educational purpose, and non-forecast status.
- **Two-Column Workspace (responsive stack on smaller viewports):**
  - **Left Rail (Control Panel):** Preset selector, Saved Scenarios manager (Save / Load / Delete via SQLite), Simulation Settings (population, horizon, trials, seed, uncertainty %), Resource-specific Disruption sliders, and Intervention levers, plus "Run Simulation" (and debounced auto-update option).
  - **Main Canvas (Visualizations):**
    - Resource selector tabs (`Potable Water`, `Emergency Food`, `Backup Power`) with shortage indicator badges.
    - 4 KPI comparison cards showing Baseline → Intervention and delta badges.
    - **Chart 1 (Plotly.js): Resource Shortage Gap & Uncertainty (`P10–P90` Band + `P50` Median)** comparing Baseline vs. Intervention with shaded Disruption Window.
    - **Chart 2 (Plotly.js): Reserve Inventory Trajectory (`P10–P90` Band + `P50` Median)** showing drawdown and recovery.
    - **Expandable/Tabbed Model Assumptions & Limitations Panel:** Shows equations, parameter definitions, and key limitations directly in the app.

---

## 7. Testing & Verification Strategy

### Backend (`pytest`, `mypy --strict`, `ruff`)
1. **Mathematical Invariants (`test_engine_behavior.py`):**
   - `0 <= stock <= effective_cap` and `gap >= 0` across all resources, trials, and days.
   - Conservation check: `served + gap == demand` (within floating-point tolerance).
   - Determinism: identical config + `seed` produces bit-identical arrays.
   - Zero-uncertainty mode (`uncertainty_pct = 0`): `P10 == P50 == P90`.
   - Monotonicity:
     - Higher disruption severity yields `>=` total unmet demand (same seed).
     - Enabling interventions (extra reserves, rationing, or emergency aid) yields `<=` total unmet demand compared to Baseline (same seed).
   - Edge cases:
     - `0%` disruption with `supply_ratio >= 1.0` and `uncertainty_pct = 0` → `0` unmet demand.
     - `100%` supply cut with `0` initial reserve and `uncertainty_pct = 0` → `gap == demand` during the full disruption window.
2. **API Contract & Error Handling (`test_api.py`):**
   - `/health`, `/presets`, `/simulate` return expected schema and non-empty disclaimer.
   - Out-of-bounds payloads (negative population, `severity_pct > 100`, `trials > 1000`) return HTTP `422`.
   - `/scenarios` POST → GET → DELETE lifecycle + 404 on unknown ID.
3. **SQLite Persistence (`test_repository.py`):**
   - CRUD round-trip on isolated `tmp_path` database file; verifies invalid IDs handled cleanly.

### Frontend (`Vitest` + React Testing Library + `tsc --noEmit`)
- Renders persistent educational disclaimer without predictive framing.
- Loads presets and initial simulation results, displays Baseline vs. Intervention KPI comparisons.
- Allows switching resource tabs, toggling/updating parameters, and triggering re-simulation.
- Handles API failure states gracefully with user-visible error feedback.

### Reproducibility Check
- `docker compose up --build` starts backend + frontend cleanly and serves working UI + `/api/v1/health`.
- Manual local instructions in `README.md` verified end-to-end.
