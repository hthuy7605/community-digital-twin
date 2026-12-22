# Community Digital Twin

**Configurable educational simulation for exploring synthetic community resource shortages, intervention trade-offs, and uncertainty over time.**

> **Educational Notice:** All scenarios use **100% synthetic data**. Outputs explore stylized *"what-if"* sensitivity under explicit assumptions ([ASSUMPTIONS.md](./ASSUMPTIONS.md)) and are **never** presented as real-world forecasts or emergency predictions.

---

## Features

- **Synthetic Multi-Resource Stock-and-Flow Engine (Python + NumPy):** Models daily demand, storage capacity, replenishment, supply disruptions, linear recovery, and demand surges across **Potable Water**, **Emergency Food**, and **Backup Power**.
- **Monte Carlo Uncertainty & Fair Comparison:** Runs 50–1,000 seeded trials using **Common Random Numbers (CRN)** so Baseline vs. Intervention differences isolate policy impact rather than random noise, reporting `P10 / P50 / P90` daily bands and stockout probabilities.
- **Interactive Scenario Workbench (React + TypeScript + Plotly.js):**
  - 4 curated disruption presets (*Coastal Storm & Grid Outage*, *Prolonged Drought*, *Regional Winter Supply Chain Freeze*, *Multi-Hazard Peak Demand Surge*).
  - Interactive parameter sliders (with hover/focus guides, pending-change indicator, and explicit **Run Simulation** trigger) for community size, horizon, stochastic uncertainty, per-resource disruptions, and intervention levers (extra reserves, conservation rationing, emergency aid & mobilization delay).
  - Interactive Plotly.js fan charts (`P10–P90` envelopes + `P50` medians + shaded outage window) with zoom, pan, unified hover comparison, and PNG export.
  - Persistent local **SQLite** scenario storage for saving, reloading, and deleting custom synthetic scenarios (zero PII).
- **Transparent Assumptions & Behavioral Test Suite:** Automated `pytest` behavioral/invariant tests (conservation, determinism, monotonicity, boundary cases), FastAPI/SQLite tests, `mypy --strict`, `ruff`, and React/Vitest UI tests.

---

## Architecture

```text
Community Digital Twin/
├── backend/                  # FastAPI + NumPy Monte Carlo engine + stdlib SQLite
│   ├── src/community_twin/
│   │   ├── simulation/       # Pure NumPy engine, domain models, 4 synthetic presets
│   │   ├── storage/          # Parameterized SQLite scenario repository (0 PII)
│   │   ├── api/              # Pydantic v2 schemas & /api/v1 endpoints
│   │   ├── config.py         # Environment-driven runtime config
│   │   └── main.py           # FastAPI app factory & lifespan
│   └── tests/                # Behavioral, repository & API test suites
├── frontend/                 # React 19 + TypeScript + Vite + Tailwind + Plotly.js
│   └── src/
│       ├── api/              # Typed fetch client with AbortController support
│       ├── components/       # Disclaimer, Controls, KPIs, Plotly Fan Charts, Assumptions
│       └── tests/            # Vitest + React Testing Library tests
├── docs/specs/               # Design specification
├── ASSUMPTIONS.md            # Equations, synthetic baselines & simplifications
├── docker-compose.yml        # One-command reproducible stack
└── .env.example              # Safe non-secret environment template
```

---

## Quick Start

### Option 1: Docker Compose (Recommended — One Command)

```bash
cp .env.example .env
docker compose up --build
```

- **Web UI:** http://localhost:3000
- **Backend API & OpenAPI Docs:** http://localhost:8000/docs
- **Health Check:** http://localhost:8000/api/v1/health

Stop and remove containers:

```bash
docker compose down
```

### Option 2: Local Development (Without Docker)

**Prerequisites:** Python 3.11+ with [`uv`](https://docs.astral.sh/uv/), Node.js 22+.

1. **Copy environment template:**
   ```bash
   cp .env.example .env
   ```

2. **Start Backend (FastAPI + SQLite):**
   ```bash
   cd backend
   uv sync --extra dev
   uv run uvicorn community_twin.main:app --reload --port 8000
   ```

3. **Start Frontend (React + Vite):**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open http://localhost:5173 (Vite proxies `/api/*` to `http://localhost:8000`).

### Option 3: Deploy on Vercel (Free Tier — All-in-One)

This repository includes `vercel.json`, `api/index.py`, and root `requirements.txt` so both the Vite React UI and the Python FastAPI Monte Carlo backend deploy together on Vercel's Hobby (Free) tier with zero extra configuration:

1. Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repository.
2. Keep the repository root as the **Root Directory** (Vercel automatically reads `vercel.json`).
3. Click **Deploy** — no secrets or environment variables are required.

> **Serverless Storage Note:** On Vercel (`VERCEL=1`), SQLite defaults to `/tmp/community_twin.db`, which is ephemeral across cold starts/instances. Use Docker Compose or local mode for persistent saved scenarios.

---

## Running Tests & Static Verification

### Backend (`pytest`, `mypy --strict`, `ruff`)
```bash
cd backend
uv run pytest -v
uv run mypy src/community_twin
uv run ruff check src tests
```

### Frontend (`Vitest`, TypeScript, Production Build)
```bash
cd frontend
npm test
npm run typecheck
npm run build
```

---

## API Summary (`/api/v1`)

| Method & Path | Description |
| :--- | :--- |
| `GET /api/v1/health` | Service and SQLite reachability check |
| `GET /api/v1/presets` | Returns the 4 curated synthetic disruption presets |
| `POST /api/v1/simulate` | Runs paired Baseline vs. Intervention Monte Carlo simulation with CRN |
| `GET /api/v1/scenarios` | Lists saved custom synthetic scenarios from SQLite |
| `POST /api/v1/scenarios` | Validates and stores a named synthetic scenario configuration |
| `DELETE /api/v1/scenarios/{id}` | Removes a saved scenario by ID |

---

## Privacy & Secrets Posture

- **Zero Personal Information (PII):** The application has no user accounts, does not collect names/emails/addresses/IPs, and persists only synthetic numerical scenario configurations.
- **No Hardcoded Secrets:** All runtime configuration (`HOST`, `PORT`, `DATABASE_PATH`, `CORS_ORIGINS`, `VITE_API_BASE_URL`) is loaded from environment variables (and `.env` locally via `python-dotenv`, without overriding explicit environment variables). `.env` and `*.db` files are excluded via `.gitignore`; only `.env.example` is committed. Docker Compose binds ports to `127.0.0.1` by default so the unauthenticated local API is not exposed to the LAN.
- **Open-Source Tooling Only:** Built exclusively with free, open-source libraries (Python, FastAPI, NumPy, SQLite, React, TypeScript, Vite, Tailwind CSS, Plotly.js, Vitest, Pytest, Docker, Nginx).

---

## Limitations & Future Work

See [ASSUMPTIONS.md](./ASSUMPTIONS.md) for the complete mathematical model. Key v1 limitations include:

- **Not a Forecast:** Stylized synthetic baselines cannot predict real municipal outages or replace domain-specific engineering models.
- **Single-Zone Aggregation:** Treats the community as one aggregate pool without modeling spatial infrastructure topology, vulnerable subgroups, or last-mile delivery bottlenecks.
- **No Automatic Cross-Resource Coupling:** In v1, power outages do not automatically degrade water pumping capacity unless modeled explicitly by the user via per-resource disruption sliders.
- **No Economic / Staffing Trade-Offs:** Intervention costs, shelf-life/spoilage, and emergency responder staffing constraints are not quantified.
- **Single-Node SQLite Storage:** Saved scenarios live in a local SQLite database without multi-user access controls (appropriate for local/educational workshops). When deployed on Vercel Serverless (`VERCEL=1`), SQLite writes to ephemeral `/tmp` storage and resets across cold starts.

---

## License

MIT
