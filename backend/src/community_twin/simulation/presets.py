"""Curated synthetic disruption presets for educational exploration."""

from __future__ import annotations

from community_twin.simulation.models import (
    DisruptionConfig,
    InterventionConfig,
    ScenarioPreset,
    SimulationConfig,
)


def get_presets() -> list[ScenarioPreset]:
    """Return the four curated synthetic disruption presets."""
    return [
        ScenarioPreset(
            id="coastal-storm",
            name="Coastal Storm & Grid Outage",
            summary=(
                "Severe power outage (85%, 5 days) and municipal pumping stress (65%, 4 days) "
                "with moderate food transit delays starting Day 4."
            ),
            config=SimulationConfig(
                population=5000,
                horizon_days=30,
                trials=300,
                seed=42,
                uncertainty_pct=15.0,
                disruptions={
                    "water": DisruptionConfig(
                        start_day=4,
                        duration_days=4,
                        severity_pct=65.0,
                        recovery_days=3,
                        demand_surge_pct=10.0,
                    ),
                    "food": DisruptionConfig(
                        start_day=4,
                        duration_days=3,
                        severity_pct=40.0,
                        recovery_days=2,
                        demand_surge_pct=5.0,
                    ),
                    "power": DisruptionConfig(
                        start_day=4,
                        duration_days=5,
                        severity_pct=85.0,
                        recovery_days=3,
                        demand_surge_pct=15.0,
                    ),
                },
                intervention=InterventionConfig(
                    extra_reserve_days=2.0,
                    rationing_pct=20.0,
                    emergency_supply_pct=35.0,
                    aid_delay_days=2,
                ),
            ),
        ),
        ScenarioPreset(
            id="prolonged-drought",
            name="Prolonged Drought & Water Main Stress",
            summary=(
                "Sustained 55% potable water reduction for 14 days with a 5-day recovery "
                "and +15% heatwave demand surge starting Day 3."
            ),
            config=SimulationConfig(
                population=5000,
                horizon_days=30,
                trials=300,
                seed=108,
                uncertainty_pct=12.0,
                disruptions={
                    "water": DisruptionConfig(
                        start_day=3,
                        duration_days=14,
                        severity_pct=55.0,
                        recovery_days=5,
                        demand_surge_pct=15.0,
                    ),
                    "food": DisruptionConfig(
                        start_day=6,
                        duration_days=5,
                        severity_pct=20.0,
                        recovery_days=2,
                        demand_surge_pct=0.0,
                    ),
                    "power": DisruptionConfig(
                        start_day=3,
                        duration_days=8,
                        severity_pct=25.0,
                        recovery_days=3,
                        demand_surge_pct=20.0,
                    ),
                },
                intervention=InterventionConfig(
                    extra_reserve_days=3.0,
                    rationing_pct=25.0,
                    emergency_supply_pct=30.0,
                    aid_delay_days=3,
                ),
            ),
        ),
        ScenarioPreset(
            id="supply-chain-freeze",
            name="Regional Winter Supply Chain Freeze",
            summary=(
                "Blocked regional freight cuts emergency food inflow by 70% for 7 days "
                "and backup fuel deliveries by 50% for 6 days starting Day 5."
            ),
            config=SimulationConfig(
                population=5000,
                horizon_days=30,
                trials=300,
                seed=256,
                uncertainty_pct=18.0,
                disruptions={
                    "water": DisruptionConfig(
                        start_day=5,
                        duration_days=3,
                        severity_pct=30.0,
                        recovery_days=2,
                        demand_surge_pct=0.0,
                    ),
                    "food": DisruptionConfig(
                        start_day=5,
                        duration_days=7,
                        severity_pct=70.0,
                        recovery_days=3,
                        demand_surge_pct=10.0,
                    ),
                    "power": DisruptionConfig(
                        start_day=5,
                        duration_days=6,
                        severity_pct=50.0,
                        recovery_days=3,
                        demand_surge_pct=20.0,
                    ),
                },
                intervention=InterventionConfig(
                    extra_reserve_days=2.5,
                    rationing_pct=15.0,
                    emergency_supply_pct=40.0,
                    aid_delay_days=3,
                ),
            ),
        ),
        ScenarioPreset(
            id="multi-hazard-surge",
            name="Multi-Hazard Peak Demand Surge",
            summary=(
                "Simultaneous 50-60% supply drop across all three resources for 6 days "
                "compounded by a +25% community demand surge starting Day 6."
            ),
            config=SimulationConfig(
                population=5000,
                horizon_days=30,
                trials=300,
                seed=512,
                uncertainty_pct=20.0,
                disruptions={
                    "water": DisruptionConfig(
                        start_day=6,
                        duration_days=6,
                        severity_pct=60.0,
                        recovery_days=4,
                        demand_surge_pct=25.0,
                    ),
                    "food": DisruptionConfig(
                        start_day=6,
                        duration_days=6,
                        severity_pct=55.0,
                        recovery_days=3,
                        demand_surge_pct=25.0,
                    ),
                    "power": DisruptionConfig(
                        start_day=6,
                        duration_days=6,
                        severity_pct=60.0,
                        recovery_days=4,
                        demand_surge_pct=25.0,
                    ),
                },
                intervention=InterventionConfig(
                    extra_reserve_days=3.0,
                    rationing_pct=25.0,
                    emergency_supply_pct=45.0,
                    aid_delay_days=2,
                ),
            ),
        ),
    ]
