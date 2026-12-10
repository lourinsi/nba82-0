import { useSyncExternalStore } from "react";
import type { Accolades } from "./GameCourt";
import { requestApiJson } from "./apiClient";

// Reactive client mirror of `nba_82-0_server/accoladeWeights.js` (the single
// source of truth). No hardcoded weight numbers live on the frontend; values
// are hydrated from `GET /api/legacy-engine-config`.
export const ACCOLADE_WEIGHTS = {
  finals_mvp_count: 0,
  estimated_finals_mvp_count: 0,
  mvp_count: 0,
  estimated_mvp_count: 0,
  mvp_shares: 0,
  estimated_mvp_shares: 0,
  aba_mvp_count: 0,
  aba_mvp_shares: 0,
  aba_playoffs_mvp_count: 0,
  all_nba_1st: 0,
  all_nba_2nd: 0,
  all_nba_3rd: 0,
  aba_all_league_1st: 0,
  aba_all_league_2nd: 0,
  dpoy_count: 0,
  estimated_dpoy_count: 0,
  dpoy_shares: 0,
  estimated_dpoy_shares: 0,
  all_def_1st: 0,
  all_def_2nd: 0,
  aba_all_def_1st: 0,
  aba_all_def_2nd: 0,
  scoring_titles: 0,
  assist_titles: 0,
  rebound_titles: 0,
  aba_scoring_titles: 0,
  aba_assist_titles: 0,
  aba_rebound_titles: 0,
  three_point_titles: 0,
  steal_titles: 0,
  block_titles: 0,
  all_star_mvp_count: 0,
  aba_all_star_mvp_count: 0,
  three_point_contest_wins: 0,
  all_star_selections: 0,
  aba_all_star_selections: 0,
  championship_rings: 0,
  aba_championship_rings: 0,
  "6moy": 0,
  most_improved: 0,
  roy_won: 0,
  aba_rookie_of_year_count: 0,
  all_rookie_1st: 0,
  all_rookie_2nd: 0,
  seasons_played: 0,
  games_started: 0,
} satisfies Partial<Record<keyof Accolades, number>>;

export type BaseAccoladeWeightKey = keyof typeof ACCOLADE_WEIGHTS;

type LegacyEngineConfigResponse = {
  accoladeWeights?: Record<string, number>;
  baseAccoladeWeights?: Record<string, number>;
};

let weightsVersion = 0;
let syncPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  weightsVersion += 1;
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeToAccoladeWeights(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAccoladeWeightsVersion() {
  return weightsVersion;
}

export function useAccoladeWeightsVersion() {
  return useSyncExternalStore(
    subscribeToAccoladeWeights,
    getAccoladeWeightsVersion,
    () => 0,
  );
}

export function applyBaseAccoladeWeights(weights: Record<string, number> | undefined) {
  if (!weights || typeof weights !== "object") {
    return false;
  }

  let changed = false;

  for (const key of Object.keys(ACCOLADE_WEIGHTS) as BaseAccoladeWeightKey[]) {
    const rawValue = weights[key];
    const value = Number(rawValue);
    if (Number.isFinite(value) && ACCOLADE_WEIGHTS[key] !== value) {
      ACCOLADE_WEIGHTS[key] = value;
      changed = true;
    }
  }

  if (changed) {
    notifyListeners();
  }

  return changed;
}

export function syncAccoladeWeightsFromApi(force = false): Promise<void> {
  if (syncPromise && !force) {
    return syncPromise;
  }

  const request = requestApiJson<LegacyEngineConfigResponse>("/api/legacy-engine-config")
    .then((config) => {
      applyBaseAccoladeWeights(config?.baseAccoladeWeights ?? config?.accoladeWeights);
    })
    .catch(() => {
      // Allow retry if the API was temporarily unreachable.
      if (syncPromise === request) {
        syncPromise = null;
      }
    });

  syncPromise = request;
  return request;
}
