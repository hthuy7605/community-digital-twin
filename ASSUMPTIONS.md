# Model Assumptions, Equations & Educational Scope

> **Educational Disclaimer:** Community Digital Twin is an **educational simulation tool** driven exclusively by **synthetic data**. All charts, percentile bands, and KPI deltas illustrate stylized *what-if* sensitivity under the explicit assumptions listed below. They are **not** real-world forecasts, predictions, or emergency dispatch recommendations.

---

## 1. Synthetic Resource Baselines

The default synthetic town models `5,000` residents over a `30`-day horizon (configurable `100–250,000` residents and `7–60` days). Each resource uses stylized per-capita essential demand rates:

| Resource | Unit | Default Daily Demand / Person | Normal Supply Ratio | Initial Reserve (Days) | Max Storage Capacity (Days) |
| :--- | :--- | ---: | ---: | ---: | ---: |
| **Potable Water** (`water`) | Liters | `15.0` | `1.05x` | `3.0` | `5.0` |
| **Emergency Food** (`food`) | Meals | `2.5` | `1.05x` | `5.0` | `10.0` |
| **Backup Power** (`power`) | kWh | `3.0` | `1.05x` | `2.0` | `4.0` |

*For any population `P`:*
- `BaseDemand = P × per_capita_demand`
- `BaseSupply = BaseDemand × supply_ratio`
- `InitialStock = BaseDemand × (initial_reserve_days + extra_reserve_days)`
- `EffectiveCapacity = max(BaseDemand × max_capacity_days, InitialStock)`

---

## 2. Stochastic Monte Carlo Mechanics & Common Random Numbers

To represent uncertainty without pretending exact determinism, the engine runs `N` Monte Carlo trials (`50–1,000`, default `300`) using `numpy.random.default_rng` seeded deterministically per resource (`SeedSequence([seed, resource_index + 1])`).

1. **Common Random Numbers (CRN):** Demand noise, supply noise, outage duration jitter, and outage severity jitter are drawn once per resource and reused identically across both **Baseline** and **Intervention**. This guarantees that observed improvements reflect the intervention levers rather than Monte Carlo sampling variance.
2. **Cross-Resource Seed Isolation:** Each resource draws from an independent child `SeedSequence`, so editing disruption parameters on `power` never changes random draws for `water` or `food`.
3. **Bounded Daily Noise:**
   - Demand noise: `clip(Normal(1.0, σ), 0.5, 1.5)` where `σ = uncertainty_pct / 100`.
   - Supply noise: `clip(Normal(1.0, 0.75σ), 0.5, 1.5)`.
   - Outage duration jitter (when `duration_days > 0` and `severity_pct > 0`): `max(1, round(duration_days + Normal(0, max(0.5, duration_days × σ))))`.
   - Outage severity jitter: `clip((severity_pct / 100) × Normal(1.0, 0.5σ), 0.0, 1.0)`.
   - Setting `uncertainty_pct = 0` switches the engine into exact deterministic mode (`P10 == P50 == P90`).

---

## 3. Daily Stock-and-Flow Conservation Equations

For each trial `n` and day `t = 1..H`:

```text
Demand(n, t)    = BaseDemand × DemandNoise(n, t) × SurgeMult(n, t) × RationMult(n, t)
Supply(n, t)    = max(0, BaseSupply × (1 - DisruptionLoss(n, t)) × SupplyNoise(n, t) + EmergencyAid(n, t))
Available(n, t) = Stock(n, t-1) + Supply(n, t)
Served(n, t)    = min(Demand(n, t), Available(n, t))
Gap(n, t)       = max(0, Demand(n, t) - Available(n, t))
Stock(n, t)     = clip(Available(n, t) - Demand(n, t), 0, EffectiveCapacity)
```

Where:
- **Linear Recovery Ramp:** After the outage window `[start_day, start_day + dur_eff)`, fractional supply loss steps down linearly over `recovery_days` toward `0`.
- **Rationing Trigger (Intervention only):** Reduces daily demand by `rationing_pct` on any day with active disruption loss or when prior stock falls below `1.5 × BaseDemand`.
- **Emergency Aid (Intervention only):** Adds `(emergency_supply_pct / 100) × BaseDemand` on disrupted days starting at `start_day + aid_delay_days`.

---

## 4. Verified Model Properties

The automated test suite (`backend/tests/test_engine_behavior.py`) directly checks:
- **Conservation & Non-negativity:** `0 <= Stock <= EffectiveCapacity`, `Gap >= 0`, and `0 <= P10 <= P50 <= P90`.
- **Reproducibility:** Identical inputs + `seed` produce bit-identical outputs.
- **Monotonicity:** Higher disruption severity never reduces Baseline unmet demand; enabling intervention levers never increases unmet demand relative to Baseline on the same seed.
- **Boundary Cases:** `0%` disruption yields `0` unmet demand and finite `0.0%` delta; `100%` outage with `0` reserves produces exact full-demand shortages; outages starting past `horizon_days` slice cleanly.

---

## 5. Simplifications & Limitations

1. **Aggregate single-zone town:** Spatial distribution bottlenecks, road closures, and neighborhood vulnerability differences are not modeled.
2. **Independent resources in v1:** Power outages do not automatically cascade into water pumping capacity unless configured jointly by the user.
3. **No behavioral panic or spoilage:** Household stockpiling, rationing non-compliance, and perishable food spoilage are excluded.
4. **No financial or staffing constraints:** Pre-positioned reserves and emergency aid have no dollar cost, warehouse footprint, or labor limits attached.
5. **Synthetic data only:** Parameter defaults are stylized textbook ranges for educational workshops, not calibrated to any real municipality.
