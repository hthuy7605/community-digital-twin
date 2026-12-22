export type ParameterKey =
  | "population"
  | "horizon_days"
  | "uncertainty_pct"
  | "trials"
  | "seed"
  | "severity_pct"
  | "start_day"
  | "duration_days"
  | "recovery_days"
  | "demand_surge_pct"
  | "extra_reserve_days"
  | "rationing_pct"
  | "emergency_supply_pct"
  | "aid_delay_days";

export interface ParameterGuide {
  summary: string;
  increase: string;
  decrease: string;
  interaction: string;
}

export const PARAMETER_GUIDES: Record<ParameterKey, ParameterGuide> = {
  population: {
    summary:
      "Total synthetic residents served by the town's water, food, and backup power systems.",
    increase:
      "Scales daily demand, supply, storage capacity, and absolute shortage volumes proportionally.",
    decrease:
      "Reduces absolute unmet volumes (Liters, Meals, kWh) while keeping relative reserve ratios similar.",
    interaction:
      "Because default supply and reserves scale with population, stockout probability stays nearly invariant while total unmet demand scales linearly; combine with Supply Drop Severity to compare small-town vs. larger-community gap magnitudes.",
  },
  horizon_days: {
    summary:
      "Total number of simulated days displayed on the charts and summed into cumulative KPIs.",
    increase:
      "Reveals post-disruption reserve recovery and whether prolonged outages cause delayed stockouts.",
    decrease:
      "Focuses tightly on the immediate shock window; automatically clamps Outage Start Day within the horizon.",
    interaction:
      "Pair with Outage Start Day, Outage Duration, and Recovery Ramp: if the outage extends past the horizon, late-stage recovery or tail shortages will be cut off.",
  },
  uncertainty_pct: {
    summary:
      "Controls random day-to-day volatility in demand, supply, outage length, and outage severity across trials.",
    increase:
      "Widens the shaded P10–P90 uncertainty band and raises worst-case (P90) shortages and tail stockout risk.",
    decrease:
      "Narrows the P10–P90 spread; setting 0% runs a purely deterministic model where P10 = P50 = P90.",
    interaction:
      "Combine with Monte Carlo Trials: higher uncertainty benefits from more trials (300–1,000) to keep P10/P90 quantile estimates smooth.",
  },
  trials: {
    summary:
      "Number of independent Monte Carlo simulation runs averaged to estimate P10/P50/P90 bands and stockout probability.",
    increase:
      "Produces smoother, more stable percentile curves and stockout percentages at a slight compute cost.",
    decrease:
      "Runs faster for quick exploration, though P10/P90 curves may look noisier under high uncertainty.",
    interaction:
      "Works closely with Stochastic Uncertainty and Random Seed: when Uncertainty is 0%, extra trials produce identical results.",
  },
  seed: {
    summary:
      "Deterministic integer seed driving the pseudo-random number generator for reproducible runs.",
    increase:
      "Generates a different random sequence of daily shocks while keeping identical statistical distributions.",
    decrease:
      "Changes the sampled sequence; reusing the same seed reproduces bit-identical outputs.",
    interaction:
      "Baseline and Intervention always share the exact same seed draws (Common Random Numbers), so changing Intervention Levers under a fixed seed isolates policy impact cleanly.",
  },
  severity_pct: {
    summary:
      "Percentage of normal daily supply inflow lost for the active resource during the outage window.",
    increase:
      "Drains reserve inventory faster, deepens Peak Daily Gap, and raises Stockout Probability.",
    decrease:
      "Leaves more baseline inflow intact; at 0% severity no outage occurs for this resource.",
    interaction:
      "Strongly interacts with Outage Duration and Emergency Aid Inflow: high severity (>70%) quickly exhausts baseline reserves unless offset by Extra Reserves or rapid Emergency Aid.",
  },
  start_day: {
    summary:
      "First simulation day (1-indexed) on which the supply disruption begins for the active resource.",
    increase:
      "Gives normal 1.05x supply extra pre-outage days to top up reserves toward maximum storage capacity.",
    decrease:
      "Triggers the outage earlier before reserves can build any additional buffer.",
    interaction:
      "Interacts with Horizon Length and Aid Mobilization Delay: emergency aid activates starting at Start Day + Aid Delay, while pre-outage surplus builds up before Start Day.",
  },
  duration_days: {
    summary:
      "Nominal length of the peak supply disruption before linear recovery begins (subject to jitter when uncertainty > 0%).",
    increase:
      "Extends reserve drawdown, sharply increasing Expected Shortage Days and Total Unmet Demand once buffers empty.",
    decrease:
      "Shortens the shock so existing storage buffers may absorb the entire event without stockout.",
    interaction:
      "Compare directly against Pre-positioned Extra Reserves and Aid Mobilization Delay: if Duration exceeds total reserve days and Aid Delay is long, deep shortages appear mid-outage.",
  },
  recovery_days: {
    summary:
      "Number of days after the main outage over which lost supply ramps linearly back to 100%.",
    increase:
      "Prolongs partial supply impairment, delaying reserve replenishment and extending tail shortages.",
    decrease:
      "Restores full normal supply immediately after Outage Duration ends (step recovery at 0 days).",
    interaction:
      "Interacts with Demand Conservation / Rationing: because rationing stays active during recovery loss and low-stock days, longer recovery windows keep conservation engaged longer.",
  },
  demand_surge_pct: {
    summary:
      "Extra percentage demand spike (e.g., heatwave water use or emergency heating power) while the outage or recovery is active.",
    increase:
      "Accelerates reserve depletion and widens Peak Daily Gap even under moderate supply drops.",
    decrease:
      "Keeps community demand near normal per-capita baselines throughout the disruption.",
    interaction:
      "Directly counteracted by Demand Conservation / Rationing: pairing +25% Demand Surge with 20% Rationing roughly neutralizes net demand growth during the shock.",
  },
  extra_reserve_days: {
    summary:
      "Pre-positioned emergency stockpile added before Day 1, measured in days of normal community demand.",
    increase:
      "Delays the onset of stockout day-for-day and reduces or eliminates short-to-medium outage gaps.",
    decrease:
      "Relies purely on baseline municipal storage (Water 3d, Food 5d, Power 2d), leaving thin margins for severe shocks.",
    interaction:
      "Acts as a bridge for Aid Mobilization Delay: adding enough Extra Reserves to cover the Aid Delay prevents shortages while waiting for outside supply to arrive.",
  },
  rationing_pct: {
    summary:
      "Demand reduction applied during active disruption days or whenever reserves dip below 1.5 days of demand.",
    increase:
      "Stretches existing reserves further, flattens Peak Daily Gap, and cuts unmet demand across the whole outage.",
    decrease:
      "Maintains full nominal consumption, exhausting storage sooner during prolonged disruptions.",
    interaction:
      "Compounds with Extra Reserves and offsets Disruption Demand Surge; effective even before Emergency Aid arrives (0-day delay).",
  },
  emergency_supply_pct: {
    summary:
      "External emergency inflow (e.g., water tankers, food deliveries, mobile generators) as a % of normal daily demand.",
    increase:
      "Directly replaces lost supply during active outage and recovery days, shrinking sustained shortage gaps and stockout risk.",
    decrease:
      "Limits mid-crisis inflow so recovery depends mostly on reserves and rationing.",
    interaction:
      "Activates once Aid Mobilization Delay has elapsed and continues throughout both Outage Duration and Recovery Ramp (whenever supply loss > 0%); ineffective only if Aid Delay >= Outage Duration + Recovery Ramp.",
  },
  aid_delay_days: {
    summary:
      "Days after Outage Start Day before Emergency Aid Inflow begins arriving in the community.",
    increase:
      "Leaves a wider unprotected gap early in the crisis; if delay reaches Outage Duration + Recovery Ramp, aid arrives after supply loss has already ended.",
    decrease:
      "Brings emergency supply online sooner (0 days = immediate response), cutting both peak gap and shortage days.",
    interaction:
      "Tightly coupled with Emergency Aid Inflow, Recovery Ramp, and Extra Reserves: longer Aid Delay requires more Pre-positioned Extra Reserves or Rationing to bridge the early gap.",
  },
};
