import type {
  SavedScenario,
  SaveScenarioPayload,
  ScenarioPreset,
  SimulationConfig,
  SimulationResponse,
} from "../types/simulation";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || "/api/v1";

interface ApiErrorBody {
  detail?: string | Array<{ msg?: string; loc?: Array<string | number> }>;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as ApiErrorBody;
    if (typeof body.detail === "string" && body.detail.trim()) {
      return body.detail;
    }
    if (Array.isArray(body.detail) && body.detail.length > 0) {
      return body.detail
        .map((item) => {
          const path = item.loc ? item.loc.join(".") : "input";
          return `${path}: ${item.msg ?? "invalid value"}`;
        })
        .join("; ");
    }
  } catch {
    // Fall through to status text when body is not JSON.
  }
  return `Request failed with HTTP ${response.status}`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }
  return (await response.json()) as T;
}

export function fetchPresets(signal?: AbortSignal): Promise<ScenarioPreset[]> {
  return requestJson<ScenarioPreset[]>("/presets", { method: "GET", signal });
}

export function runSimulationApi(
  config: SimulationConfig,
  signal?: AbortSignal,
): Promise<SimulationResponse> {
  return requestJson<SimulationResponse>("/simulate", {
    method: "POST",
    body: JSON.stringify(config),
    signal,
  });
}

export function fetchSavedScenarios(signal?: AbortSignal): Promise<SavedScenario[]> {
  return requestJson<SavedScenario[]>("/scenarios", { method: "GET", signal });
}

export function saveScenarioApi(payload: SaveScenarioPayload): Promise<SavedScenario> {
  return requestJson<SavedScenario>("/scenarios", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function deleteScenarioApi(scenarioId: string): Promise<void> {
  const response = await fetch(`${API_BASE}/scenarios/${encodeURIComponent(scenarioId)}`, {
    method: "DELETE",
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }
}
