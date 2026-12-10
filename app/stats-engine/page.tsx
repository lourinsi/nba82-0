"use client";

import { useEffect, useMemo, useState } from "react";
import { getCachedPlayers, loadApiJson, loadPlayers as loadCachedPlayers } from "../apiClient";
import "../legacy-engine/legacy-engine.css";

const TEST_PLAYER_NAME = "Michael Jordan";
const FALLBACK_SCALING_FACTOR = 250;
const FALLBACK_WS_48_BASELINE = 0.1;

type StatWeights = {
  asts: number;
  pts: number;
  rebs: number;
  stocks: number;
  ts_impact: number;
  ts_peer_weight: number;
  ts_skill_weight: number;
  wsImpact: number;
};
type StatWeightKey = keyof StatWeights;
type ConfigStatWeights = Partial<StatWeights> & {
  tsImpact?: number;
  tsPeerWeight?: number;
  tsSkillWeight?: number;
};
type WeightField = {
  key: StatWeightKey;
  label: string;
  min: number;
  max: number;
  step: number;
  digits: number;
};
type SeasonStat = {
  season?: string | null;
  team?: string | null;
  era?: string | null;
  games_played?: number | string | null;
  gamesPlayed?: number | string | null;
  GP?: number | string | null;
  gp?: number | string | null;
  ppg?: number | string | null;
  PPG?: number | string | null;
  rpg?: number | string | null;
  RPG?: number | string | null;
  apg?: number | string | null;
  APG?: number | string | null;
  spg?: number | string | null;
  SPG?: number | string | null;
  bpg?: number | string | null;
  BPG?: number | string | null;
  ts_pct?: number | string | null;
  TS_PCT?: number | string | null;
  "TS%"?: number | string | null;
  true_shooting_pct?: number | string | null;
  trueShootingPct?: number | string | null;
  true_shooting_percentage?: number | string | null;
  ws_48?: number | string | null;
  ws_per_48?: number | string | null;
  wsPer48?: number | string | null;
};
type ClassicBlock = {
  team?: string | null;
  era?: string | null;
  points?: number | null;
};
type Player = {
  id?: string | number;
  name: string;
  career_seasons?: SeasonStat[];
  classic_points_by_team_era?: ClassicBlock[];
  legacy_points?: number | null;
};
type LeagueAverage = Record<string, number | string | null | undefined>;
type LeagueAverages = Record<string, LeagueAverage>;
type StatsEngineConfigPayload = {
  leagueAverages?: LeagueAverages;
  scalingFactor?: number;
  statWeights?: ConfigStatWeights;
  ws48Baseline?: number;
};
type ScopeOption = {
  era?: string;
  key: string;
  label: string;
  storedPoints?: number | null;
  team?: string;
};
type SeasonScore = {
  baseIndex: number;
  components: {
    asts: number;
    pts: number;
    rebs: number;
    stocks: number;
    tsHybrid: number;
    ws: number;
  };
  efficiencyModifier: number;
  issues: string[];
  points: number;
  season: string;
  team: string;
  totalIndex: number;
};
type StatLine = Record<"apg" | "bpg" | "ppg" | "rpg" | "spg" | "ts_pct" | "ws_48", number | null>;
type ScoreResult = {
  averageBaseIndex: number;
  averageEfficiencyModifier: number;
  averageIndex: number;
  componentAverages: SeasonScore["components"];
  issueCount: number;
  points: number;
  scoredSeasons: number;
  seasonScores: SeasonScore[];
  statLine: StatLine;
  totalSeasons: number;
};

const DEFAULT_WEIGHTS: StatWeights = {
  asts: 0.55,
  pts: 0.8,
  rebs: 0.45,
  stocks: 0.25,
  ts_impact: 1,
  ts_peer_weight: 0.5,
  ts_skill_weight: 0.5,
  wsImpact: 1.5,
};

const WEIGHT_FIELDS: WeightField[] = [
  { key: "pts", label: "PTS", min: 0, max: 2.5, step: 0.05, digits: 2 },
  { key: "asts", label: "AST", min: 0, max: 2.5, step: 0.05, digits: 2 },
  { key: "rebs", label: "REB", min: 0, max: 2.5, step: 0.05, digits: 2 },
  { key: "stocks", label: "Stocks", min: 0, max: 1.5, step: 0.05, digits: 2 },
  { key: "ts_impact", label: "TS% Impact", min: 0, max: 2, step: 0.01, digits: 2 },
  { key: "ts_peer_weight", label: "TS Peer Weight", min: 0, max: 1, step: 0.01, digits: 2 },
  { key: "ts_skill_weight", label: "TS Skill Weight", min: 0, max: 1, step: 0.01, digits: 2 },
  { key: "wsImpact", label: "WS/48 Impact", min: 0, max: 1.5, step: 0.01, digits: 2 },
];

const STAT_LINE_FIELDS: Array<{ key: keyof StatLine; label: string; digits: number }> = [
  { key: "ppg", label: "PTS", digits: 1 },
  { key: "rpg", label: "REB", digits: 1 },
  { key: "apg", label: "AST", digits: 1 },
  { key: "spg", label: "STL", digits: 1 },
  { key: "bpg", label: "BLK", digits: 1 },
  { key: "ts_pct", label: "TS%", digits: 3 },
  { key: "ws_48", label: "WS/48", digits: 3 },
];

const EMPTY_COMPONENTS: SeasonScore["components"] = {
  asts: 0,
  pts: 0,
  rebs: 0,
  stocks: 0,
  tsHybrid: 0,
  ws: 0,
};

const EMPTY_STAT_LINE: StatLine = {
  apg: null,
  bpg: null,
  ppg: null,
  rpg: null,
  spg: null,
  ts_pct: null,
  ws_48: null,
};

const EMPTY_SCORE: ScoreResult = {
  averageBaseIndex: 0,
  averageEfficiencyModifier: 1,
  averageIndex: 0,
  componentAverages: EMPTY_COMPONENTS,
  issueCount: 0,
  points: 0,
  scoredSeasons: 0,
  seasonScores: [],
  statLine: EMPTY_STAT_LINE,
  totalSeasons: 0,
};

const PLAYER_METRIC_KEYS: Record<keyof StatLine, string[]> = {
  apg: ["apg", "APG"],
  bpg: ["bpg", "BPG"],
  ppg: ["ppg", "PPG"],
  rpg: ["rpg", "RPG"],
  spg: ["spg", "SPG"],
  ts_pct: ["ts_pct", "TS_PCT", "TS%", "true_shooting_pct", "trueShootingPct", "true_shooting_percentage"],
  ws_48: ["ws_48", "ws_per_48", "wsPer48"],
};

const LEAGUE_METRIC_KEYS: Record<"apg" | "bpg" | "ppg" | "rpg" | "spg" | "ts_pct", string[]> = {
  apg: ["APG", "apg"],
  bpg: ["BPG", "bpg"],
  ppg: ["PPG", "ppg"],
  rpg: ["RPG", "rpg"],
  spg: ["SPG", "spg"],
  ts_pct: ["league_ts_pct", "leagueTsPct", "TS_PCT", "ts_pct", "TS%", "true_shooting_pct", "trueShootingPct"],
};

function numericValue(value: unknown) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function numberValue(value: unknown, fallback = 0) {
  const numeric = numericValue(value);
  return numeric === null ? fallback : numeric;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function roundWeight(value: number) {
  return Number(value.toFixed(4));
}

function resolveTsWeights(peerInput: unknown, skillInput?: unknown) {
  const peerWeight = numericValue(peerInput);
  const skillWeight = numericValue(skillInput);
  const peer = clamp(
    peerWeight !== null
      ? peerWeight
      : skillWeight !== null
        ? 1 - skillWeight
        : DEFAULT_WEIGHTS.ts_peer_weight,
    0,
    1,
  );

  return {
    peer: roundWeight(peer),
    skill: roundWeight(1 - peer),
  };
}

function eraAdjustedTsPct(playerTs: number, leagueTs: number) {
  return playerTs + (playerTs - leagueTs);
}

function tsHybridPct(playerTs: number, leagueTs: number, weights: StatWeights) {
  const tsWeights = resolveTsWeights(weights.ts_peer_weight, weights.ts_skill_weight);
  const adjustedTs = eraAdjustedTsPct(playerTs, leagueTs);

  return adjustedTs * tsWeights.peer + playerTs * tsWeights.skill;
}

function firstNumericValue(source: Record<string, unknown> | undefined | null, keys: string[]) {
  if (!source) {
    return null;
  }

  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      const numeric = numericValue(source[key]);

      if (numeric !== null) {
        return numeric;
      }
    }
  }

  return null;
}

function firstPositiveNumericValue(source: Record<string, unknown> | undefined | null, keys: string[]) {
  const numeric = firstNumericValue(source, keys);
  return numeric !== null && numeric > 0 ? numeric : null;
}

function seasonEndYear(season: unknown) {
  const value = String(season || "").trim();
  const fullYearRange = value.match(/^(\d{4})\D+(\d{4})/);

  if (fullYearRange) {
    return Number(fullYearRange[2]);
  }

  const shortYearRange = value.match(/^(\d{4})\D+(\d{2})/);

  if (shortYearRange) {
    const startYear = Number(shortYearRange[1]);
    const endYearSuffix = Number(shortYearRange[2]);
    const startCentury = Math.floor(startYear / 100) * 100;
    const endYear = startCentury + endYearSuffix;

    return endYear > startYear ? endYear : endYear + 100;
  }

  const singleYear = value.match(/\d{4}/);
  return singleYear ? Number(singleYear[0]) : null;
}

function seasonKeyCandidates(season: unknown) {
  const rawSeason = String(season || "").trim();

  if (!rawSeason) {
    return [];
  }

  const candidates = [rawSeason];
  const endYear = seasonEndYear(rawSeason);
  const startYear = Number(rawSeason.match(/^(\d{4})/)?.[1]);

  if (startYear && endYear) {
    candidates.push(`${startYear}-${String(endYear).slice(-2)}`);
    candidates.push(`${startYear}-${endYear}`);
  }

  return Array.from(new Set(candidates));
}

function leagueAverageForSeason(leagueAverages: LeagueAverages, season: unknown) {
  for (const key of seasonKeyCandidates(season)) {
    if (leagueAverages[key]) {
      return leagueAverages[key];
    }
  }

  return null;
}

function playerMetricValue(season: SeasonStat, metric: keyof StatLine) {
  return firstNumericValue(season as Record<string, unknown>, PLAYER_METRIC_KEYS[metric]);
}

function leagueMetricValue(leagueAverage: LeagueAverage | null, metric: keyof typeof LEAGUE_METRIC_KEYS) {
  return firstPositiveNumericValue(leagueAverage, LEAGUE_METRIC_KEYS[metric]);
}

function gamesPlayed(season: SeasonStat) {
  return firstPositiveNumericValue(season as Record<string, unknown>, ["games_played", "gamesPlayed", "gp", "GP"]);
}

function mergeWeights(statWeights: ConfigStatWeights | undefined) {
  const nextWeights = { ...DEFAULT_WEIGHTS };

  for (const field of WEIGHT_FIELDS) {
    const numeric = numericValue(statWeights?.[field.key]);

    if (numeric !== null) {
      nextWeights[field.key] = numeric;
    }
  }

  const tsImpact = numericValue(statWeights?.ts_impact ?? statWeights?.tsImpact);
  const tsPeerWeight = numericValue(statWeights?.ts_peer_weight ?? statWeights?.tsPeerWeight);
  const tsSkillWeight = numericValue(statWeights?.ts_skill_weight ?? statWeights?.tsSkillWeight);
  const tsWeights = resolveTsWeights(tsPeerWeight, tsSkillWeight);

  if (tsImpact !== null) {
    nextWeights.ts_impact = tsImpact;
  }

  nextWeights.ts_peer_weight = tsWeights.peer;
  nextWeights.ts_skill_weight = tsWeights.skill;

  return nextWeights;
}

function formatNumber(value: number, digits = 2) {
  return value.toLocaleString(undefined, {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
}

function formatOptional(value: number | null, digits = 1) {
  return value === null ? "-" : formatNumber(value, digits);
}

function formatSigned(value: number, digits = 3) {
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${formatNumber(value, digits)}`;
}

function trimNumber(value: number) {
  return Number(value.toFixed(4)).toString();
}

function normalizeSearchValue(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function scopeOptionsForPlayer(player: Player | null): ScopeOption[] {
  if (!player) {
    return [{ key: "career", label: "Career" }];
  }

  const blockOptions = (player.classic_points_by_team_era || [])
    .filter((block) => block.team && block.era)
    .map((block) => ({
      era: String(block.era),
      key: `${block.team}:${block.era}`,
      label: `${block.team} ${block.era}`,
      storedPoints: block.points,
      team: String(block.team),
    }));

  return [{ key: "career", label: "Career" }, ...blockOptions];
}

function seasonsForScope(player: Player | null, scope: ScopeOption) {
  const seasons = player?.career_seasons || [];

  if (!scope.team || !scope.era) {
    return seasons;
  }

  return seasons.filter((season) => season.team === scope.team && season.era === scope.era);
}

function averagedStatLine(seasons: SeasonStat[]): StatLine {
  const totals = Object.fromEntries(
    STAT_LINE_FIELDS.map((field) => [field.key, { games: 0, samples: 0, value: 0 }]),
  ) as Record<keyof StatLine, { games: number; samples: number; value: number }>;

  for (const season of seasons) {
    const games = gamesPlayed(season);

    for (const field of STAT_LINE_FIELDS) {
      const value = playerMetricValue(season, field.key);

      if (value === null) {
        continue;
      }

      if (games) {
        totals[field.key].games += games;
        totals[field.key].value += value * games;
      } else {
        totals[field.key].samples += 1;
        totals[field.key].value += value;
      }
    }
  }

  return Object.fromEntries(
    STAT_LINE_FIELDS.map((field) => {
      const total = totals[field.key];
      const value =
        total.games > 0
          ? total.value / total.games
          : total.samples > 0
            ? total.value / total.samples
            : null;

      return [field.key, value === null ? null : Number(value.toFixed(field.digits))];
    }),
  ) as StatLine;
}

function scoreSeason(
  season: SeasonStat,
  leagueAverages: LeagueAverages,
  weights: StatWeights,
  ws48Baseline: number,
  scalingFactor: number,
): SeasonScore | null {
  const leagueAverage = leagueAverageForSeason(leagueAverages, season.season);
  const issues: string[] = [];

  if (!leagueAverage) {
    return null;
  }

  const playerPpg = playerMetricValue(season, "ppg");
  const playerRpg = playerMetricValue(season, "rpg");
  const playerApg = playerMetricValue(season, "apg");
  const leaguePpg = leagueMetricValue(leagueAverage, "ppg");
  const leagueRpg = leagueMetricValue(leagueAverage, "rpg");
  const leagueApg = leagueMetricValue(leagueAverage, "apg");

  if (playerPpg === null || playerRpg === null || playerApg === null || !leaguePpg || !leagueRpg || !leagueApg) {
    return null;
  }

  const leagueSpg = leagueMetricValue(leagueAverage, "spg");
  const leagueBpg = leagueMetricValue(leagueAverage, "bpg");
  const hasDefensiveBaseline = leagueSpg !== null && leagueBpg !== null;
  const totalVolumeWeight = weights.pts + weights.rebs + weights.asts + weights.stocks * 2;
  const ptsWeight = hasDefensiveBaseline ? weights.pts : totalVolumeWeight / 3;
  const rebsWeight = hasDefensiveBaseline ? weights.rebs : totalVolumeWeight / 3;
  const astsWeight = hasDefensiveBaseline ? weights.asts : totalVolumeWeight / 3;
  const ptsComponent = (playerPpg / leaguePpg) * ptsWeight;
  const rebsComponent = (playerRpg / leagueRpg) * rebsWeight;
  const astsComponent = (playerApg / leagueApg) * astsWeight;
  let stocksComponent = 0;

  if (leagueSpg !== null && leagueBpg !== null) {
    const playerSpg = playerMetricValue(season, "spg");
    const playerBpg = playerMetricValue(season, "bpg");

    if (playerSpg === null || playerBpg === null) {
      return null;
    }

    stocksComponent = (playerSpg / leagueSpg) * weights.stocks + (playerBpg / leagueBpg) * weights.stocks;
  } else if (weights.stocks > 0) {
    issues.push("stocks redistributed");
  }

  const playerTs = playerMetricValue(season, "ts_pct");
  const leagueTs = leagueMetricValue(leagueAverage, "ts_pct");
  const playerWs48 = playerMetricValue(season, "ws_48");
  let tsHybrid = 0;

  if (playerTs !== null && leagueTs) {
    const hybrid = tsHybridPct(playerTs, leagueTs, weights);

    tsHybrid = Number.isFinite(hybrid) ? (hybrid - leagueTs) * weights.ts_impact : 0;
  }

  const ws = playerWs48 !== null ? (playerWs48 - ws48Baseline) * weights.wsImpact : 0;
  const efficiencyModifier = 1 + tsHybrid + ws;
  const baseIndex = ptsComponent + rebsComponent + astsComponent + stocksComponent;
  const totalIndex = baseIndex * efficiencyModifier;

  return {
    baseIndex,
    components: {
      asts: astsComponent,
      pts: ptsComponent,
      rebs: rebsComponent,
      stocks: stocksComponent,
      tsHybrid,
      ws,
    },
    efficiencyModifier,
    issues,
    points: totalIndex * scalingFactor,
    season: String(season.season || ""),
    team: String(season.team || ""),
    totalIndex,
  };
}

function scorePlayer(
  player: Player | null,
  scope: ScopeOption,
  leagueAverages: LeagueAverages,
  weights: StatWeights,
  ws48Baseline: number,
  scalingFactor: number,
): ScoreResult {
  const seasons = seasonsForScope(player, scope);
  const seasonScores = seasons
    .map((season) => scoreSeason(season, leagueAverages, weights, ws48Baseline, scalingFactor))
    .filter((score): score is SeasonScore => Boolean(score));

  if (!seasonScores.length) {
    return {
      ...EMPTY_SCORE,
      statLine: averagedStatLine(seasons),
      totalSeasons: seasons.length,
    };
  }

  const totals = seasonScores.reduce(
    (sum, seasonScore) => ({
      baseIndex: sum.baseIndex + seasonScore.baseIndex,
      components: {
        asts: sum.components.asts + seasonScore.components.asts,
        pts: sum.components.pts + seasonScore.components.pts,
        rebs: sum.components.rebs + seasonScore.components.rebs,
        stocks: sum.components.stocks + seasonScore.components.stocks,
        tsHybrid: sum.components.tsHybrid + seasonScore.components.tsHybrid,
        ws: sum.components.ws + seasonScore.components.ws,
      },
      efficiencyModifier: sum.efficiencyModifier + seasonScore.efficiencyModifier,
      issues: sum.issues + seasonScore.issues.length,
      totalIndex: sum.totalIndex + seasonScore.totalIndex,
    }),
    {
      baseIndex: 0,
      components: { ...EMPTY_COMPONENTS },
      efficiencyModifier: 0,
      issues: 0,
      totalIndex: 0,
    },
  );
  const scoredSeasons = seasonScores.length;
  const averageIndex = totals.totalIndex / scoredSeasons;

  return {
    averageBaseIndex: totals.baseIndex / scoredSeasons,
    averageEfficiencyModifier: totals.efficiencyModifier / scoredSeasons,
    averageIndex,
    componentAverages: {
      asts: totals.components.asts / scoredSeasons,
      pts: totals.components.pts / scoredSeasons,
      rebs: totals.components.rebs / scoredSeasons,
      stocks: totals.components.stocks / scoredSeasons,
      tsHybrid: totals.components.tsHybrid / scoredSeasons,
      ws: totals.components.ws / scoredSeasons,
    },
    issueCount: totals.issues,
    points: averageIndex * scalingFactor,
    scoredSeasons,
    seasonScores,
    statLine: averagedStatLine(seasons),
    totalSeasons: seasons.length,
  };
}

function weightsObjectString(weights: StatWeights) {
  const tsWeights = resolveTsWeights(weights.ts_peer_weight, weights.ts_skill_weight);

  return `const STATS_ENGINE_WEIGHTS = {
  pts: ${trimNumber(weights.pts)},
  asts: ${trimNumber(weights.asts)},
  rebs: ${trimNumber(weights.rebs)},
  stocks: ${trimNumber(weights.stocks)},
  ts_impact: ${trimNumber(weights.ts_impact)},
  ts_peer_weight: ${trimNumber(tsWeights.peer)},
  ts_skill_weight: ${trimNumber(tsWeights.skill)},
  wsImpact: ${trimNumber(weights.wsImpact)},
};`;
}

type StatsGroup = {
  id: string;
  title: string;
  keys: StatWeightKey[];
};

const WEIGHT_GROUPS: StatsGroup[] = [
  { id: "volume", title: "Volume Weights", keys: ["pts", "asts", "rebs", "stocks"] },
  {
    id: "efficiency",
    title: "Efficiency & Impact",
    keys: ["ts_impact", "ts_peer_weight", "ts_skill_weight", "wsImpact"],
  },
];

const GROUP_COLORS: Record<string, string> = {
  volume: "#2dd4a7",
  efficiency: "#4f8cff",
};

const FIELD_BY_KEY = new Map<StatWeightKey, WeightField>(WEIGHT_FIELDS.map((field) => [field.key, field]));

type EnginePreset = {
  name: string;
  apply: (base: StatWeights) => StatWeights;
};

const ENGINE_PRESETS: EnginePreset[] = [
  { name: "Balanced (Default)", apply: (base) => base },
  {
    name: "Volume Heavy",
    apply: (base) => ({
      ...base,
      pts: roundWeight(base.pts * 1.25),
      asts: roundWeight(base.asts * 1.15),
      rebs: roundWeight(base.rebs * 1.15),
      ts_impact: roundWeight(base.ts_impact * 0.7),
      wsImpact: roundWeight(base.wsImpact * 0.7),
    }),
  },
  {
    name: "Efficiency Heavy",
    apply: (base) => ({
      ...base,
      pts: roundWeight(base.pts * 0.85),
      ts_impact: roundWeight(base.ts_impact * 1.4),
      wsImpact: roundWeight(base.wsImpact * 1.4),
    }),
  },
  {
    name: "Playmaking Focus",
    apply: (base) => ({
      ...base,
      asts: roundWeight(base.asts * 1.4),
      stocks: roundWeight(base.stocks * 1.2),
    }),
  },
];

const LEADERBOARD_LIMIT = 25;

function DraftNumberInput({
  label,
  value,
  digits,
  step,
  min,
  max,
  className,
  onCommit,
}: {
  label: string;
  value: number;
  digits: number;
  step: number;
  min: number;
  max: number;
  className: string;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    if (draft === null) {
      return;
    }

    const parsed = Number(draft.trim());

    if (draft.trim() !== "" && Number.isFinite(parsed)) {
      onCommit(clamp(parsed, min, max));
    }

    setDraft(null);
  }

  return (
    <input
      aria-label={label}
      className={className}
      inputMode="decimal"
      onBlur={commit}
      onChange={(event) => setDraft(event.target.value)}
      onFocus={(event) => event.currentTarget.select()}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.currentTarget.blur();
        } else if (event.key === "Escape") {
          setDraft(null);
          event.currentTarget.blur();
        } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          event.preventDefault();
          const direction = event.key === "ArrowUp" ? 1 : -1;
          onCommit(clamp(Number((value + direction * step).toFixed(6)), min, max));
          setDraft(null);
        }
      }}
      type="text"
      value={draft ?? String(Number(value.toFixed(digits === 0 ? 0 : Math.max(digits, 4))))}
    />
  );
}

function WeightSlider({
  label,
  value,
  min,
  max,
  step,
  digits,
  editing,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  digits: number;
  editing?: boolean;
  onChange: (value: number) => void;
}) {
  const normalized = clamp(value, min, max);
  const percent = max > min ? ((normalized - min) / (max - min)) * 100 : 0;

  if (editing) {
    return (
      <div className="le-edit-row">
        <span className="le-slider-label">{label}</span>
        <DraftNumberInput
          className="le-num le-num-edit"
          digits={digits}
          label={`${label} weight`}
          max={1000}
          min={0}
          onCommit={onChange}
          step={step}
          value={value}
        />
      </div>
    );
  }

  function commit(raw: string) {
    const next = clamp(numberValue(raw), min, max);
    onChange(step >= 1 ? Math.round(next) : next);
  }

  return (
    <div className="le-slider">
      <span className="le-slider-label">{label}</span>
      <input
        aria-label={`${label} slider`}
        className="le-range"
        max={max}
        min={min}
        onChange={(event) => commit(event.target.value)}
        step={step}
        style={{ ["--pct" as string]: `${percent}%` }}
        type="range"
        value={normalized}
      />
      <DraftNumberInput
        className="le-num"
        digits={digits}
        label={label}
        max={max}
        min={min}
        onCommit={(next) => onChange(step >= 1 ? Math.round(next) : next)}
        step={step}
        value={value}
      />
    </div>
  );
}

function StatCard({
  label,
  value,
  children,
  tone,
}: {
  label: string;
  value: string;
  children?: React.ReactNode;
  tone?: "accent";
}) {
  return (
    <div className={`le-stat${tone ? ` le-stat-${tone}` : ""}`}>
      <span className="le-stat-label">{label}</span>
      <strong className="le-stat-value">{value}</strong>
      <div className="le-stat-foot">{children}</div>
    </div>
  );
}

export default function StatsEnginePage() {
  const [defaultWeights, setDefaultWeights] = useState<StatWeights>(DEFAULT_WEIGHTS);
  const [weights, setWeights] = useState<StatWeights>(DEFAULT_WEIGHTS);
  const [leagueAverages, setLeagueAverages] = useState<LeagueAverages>({});
  const [defaultWs48Baseline, setDefaultWs48Baseline] = useState(FALLBACK_WS_48_BASELINE);
  const [defaultScalingFactor, setDefaultScalingFactor] = useState(FALLBACK_SCALING_FACTOR);
  const [ws48Baseline, setWs48Baseline] = useState(FALLBACK_WS_48_BASELINE);
  const [scalingFactor, setScalingFactor] = useState(FALLBACK_SCALING_FACTOR);
  const [players, setPlayers] = useState<Player[]>([]);
  const [playersLoading, setPlayersLoading] = useState(false);
  const [playersError, setPlayersError] = useState<string | null>(null);
  const [playerSearch, setPlayerSearch] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [scopeKey, setScopeKey] = useState("career");
  const [copied, setCopied] = useState(false);
  const [leaderboardSearch, setLeaderboardSearch] = useState("");
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ volume: true, efficiency: true });
  const [showAllSeasons, setShowAllSeasons] = useState(false);
  const [activePreset, setActivePreset] = useState(0);
  const [editMode, setEditMode] = useState(false);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const effectiveWeights = useMemo(
    () => ENGINE_PRESETS[activePreset].apply(weights),
    [activePreset, weights],
  );

  const defaultSelectedPlayer = useMemo(
    () => players.find((player) => player.name === TEST_PLAYER_NAME) || players[0] || null,
    [players],
  );
  const activePlayer = selectedPlayer || defaultSelectedPlayer;
  const playerName = activePlayer?.name ?? TEST_PLAYER_NAME;

  const scopeOptions = useMemo(() => scopeOptionsForPlayer(activePlayer), [activePlayer]);
  const selectedScope = useMemo(
    () => scopeOptions.find((option) => option.key === scopeKey) || scopeOptions[0],
    [scopeKey, scopeOptions],
  );

  const selectedScore = useMemo(
    () =>
      scorePlayer(
        activePlayer,
        selectedScope,
        leagueAverages,
        effectiveWeights,
        ws48Baseline,
        scalingFactor,
      ),
    [activePlayer, effectiveWeights, leagueAverages, scalingFactor, selectedScope, ws48Baseline],
  );

  const leaderboard = useMemo(() => {
    const careerScope: ScopeOption = { key: "career", label: "Career" };
    const rows = players
      .map((player) => {
        const score = scorePlayer(
          player,
          careerScope,
          leagueAverages,
          effectiveWeights,
          ws48Baseline,
          scalingFactor,
        );

        return { player, score };
      })
      .filter((row) => row.score.scoredSeasons > 0)
      .sort((a, b) => b.score.points - a.score.points || a.player.name.localeCompare(b.player.name));

    return rows.map((row, index) => ({ ...row, rank: index + 1 }));
  }, [effectiveWeights, leagueAverages, players, scalingFactor, ws48Baseline]);

  const activeRank = leaderboard.find((row) => row.player.name === playerName)?.rank ?? null;

  const visibleLeaderboard = useMemo(() => {
    const query = normalizeSearchValue(leaderboardSearch);
    const filtered = query
      ? leaderboard.filter((row) => normalizeSearchValue(row.player.name).includes(query))
      : leaderboard;

    return { rows: filtered.slice(0, LEADERBOARD_LIMIT), total: filtered.length };
  }, [leaderboard, leaderboardSearch]);

  const sortedPlayers = useMemo(
    () =>
      [...players].sort(
        (a, b) => numberValue(b.legacy_points) - numberValue(a.legacy_points) || a.name.localeCompare(b.name),
      ),
    [players],
  );

  const pickerResults = useMemo(() => {
    const query = normalizeSearchValue(playerSearch);
    const matches = query
      ? sortedPlayers.filter((player) => normalizeSearchValue(player.name).includes(query))
      : sortedPlayers;

    return matches.slice(0, 10);
  }, [playerSearch, sortedPlayers]);

  const weightsCode = useMemo(() => weightsObjectString(effectiveWeights), [effectiveWeights]);

  const componentRows = useMemo(
    () => [
      { label: "PTS", value: selectedScore.componentAverages.pts },
      { label: "AST", value: selectedScore.componentAverages.asts },
      { label: "REB", value: selectedScore.componentAverages.rebs },
      { label: "Stocks", value: selectedScore.componentAverages.stocks },
      { label: "TS Hybrid", value: selectedScore.componentAverages.tsHybrid },
      { label: "WS/48", value: selectedScore.componentAverages.ws },
    ],
    [selectedScore],
  );
  const maxComponent = useMemo(
    () => Math.max(0.001, ...componentRows.map((row) => Math.abs(row.value))),
    [componentRows],
  );

  const volumeTotals = useMemo(() => {
    const { pts, asts, rebs, stocks } = selectedScore.componentAverages;
    const total = Math.max(pts + asts + rebs + stocks, 0.0001);

    return [
      { label: "PTS", share: pts / total, color: "#2dd4a7" },
      { label: "AST", share: asts / total, color: "#4f8cff" },
      { label: "REB", share: rebs / total, color: "#f5b942" },
      { label: "Stocks", share: stocks / total, color: "#a78bfa" },
    ];
  }, [selectedScore.componentAverages]);

  useEffect(() => {
    let active = true;

    async function loadConfig() {
      try {
        const config = await loadApiJson<StatsEngineConfigPayload>("/api/stats-engine-config");
        const nextWeights = mergeWeights(config.statWeights);
        const nextWs48 = numberValue(config.ws48Baseline, FALLBACK_WS_48_BASELINE);
        const nextScale = numberValue(config.scalingFactor, FALLBACK_SCALING_FACTOR);

        if (!active) {
          return;
        }

        setDefaultWeights(nextWeights);
        setWeights(nextWeights);
        setLeagueAverages(config.leagueAverages || {});
        setDefaultWs48Baseline(nextWs48);
        setDefaultScalingFactor(nextScale);
        setWs48Baseline(nextWs48);
        setScalingFactor(nextScale);
      } catch {
        // Keep local fallback values if the API is unavailable.
      }
    }

    loadConfig();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadPlayers() {
      try {
        const cachedPlayers = getCachedPlayers<Player>();

        setPlayersLoading(!cachedPlayers);
        setPlayersError(null);

        const playerRows = (cachedPlayers ?? (await loadCachedPlayers<Player>())).filter((player) => player.name);

        if (active) {
          setPlayers(playerRows);
        }
      } catch (error) {
        if (active) {
          setPlayersError(error instanceof Error ? error.message : "Unable to load players");
        }
      } finally {
        if (active) {
          setPlayersLoading(false);
        }
      }
    }

    loadPlayers();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!copied) {
      return;
    }

    const timeout = window.setTimeout(() => setCopied(false), 1600);

    return () => window.clearTimeout(timeout);
  }, [copied]);

  function updateWeight(key: StatWeightKey, value: number) {
    setWeights((currentWeights) => {
      if (key === "ts_peer_weight") {
        const tsWeights = resolveTsWeights(value);

        return {
          ...currentWeights,
          ts_peer_weight: tsWeights.peer,
          ts_skill_weight: tsWeights.skill,
        };
      }

      if (key === "ts_skill_weight") {
        const tsWeights = resolveTsWeights(null, value);

        return {
          ...currentWeights,
          ts_peer_weight: tsWeights.peer,
          ts_skill_weight: tsWeights.skill,
        };
      }

      return { ...currentWeights, [key]: value };
    });
  }

  function selectPlayer(player: Player) {
    setSelectedPlayer(player);
    setPlayerSearch("");
    setPickerOpen(false);
    setScopeKey("career");
    setHoverIndex(null);
  }

  function resetAll() {
    setWeights(defaultWeights);
    setWs48Baseline(defaultWs48Baseline);
    setScalingFactor(defaultScalingFactor);
    setActivePreset(0);
  }

  function toggleGroup(id: string) {
    setOpenGroups((current) => ({ ...current, [id]: !current[id] }));
  }

  async function copyWeights() {
    try {
      await navigator.clipboard.writeText(weightsCode);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  // Season trajectory chart geometry
  const seasonPoints = selectedScore.seasonScores;
  const chart = { width: 760, height: 280, left: 52, right: 20, top: 20, bottom: 38 };
  const plotW = chart.width - chart.left - chart.right;
  const plotH = chart.height - chart.top - chart.bottom;
  const pointScores = seasonPoints.map((item) => item.points);
  const rawMin = pointScores.length ? Math.min(...pointScores) : 0;
  const rawMax = pointScores.length ? Math.max(...pointScores) : 300;
  const yPad = (rawMax - rawMin) * 0.14 || 20;
  const yMin = Math.max(0, rawMin - yPad);
  const yMax = rawMax + yPad;
  const xAt = (index: number) =>
    seasonPoints.length > 1
      ? chart.left + (index / (seasonPoints.length - 1)) * plotW
      : chart.left + plotW / 2;
  const yAt = (val: number) => chart.top + (1 - (val - yMin) / (yMax - yMin || 1)) * plotH;
  const linePath = seasonPoints
    .map((item, index) => `${index ? "L" : "M"}${xAt(index).toFixed(1)},${yAt(item.points).toFixed(1)}`)
    .join(" ");
  const areaPath =
    seasonPoints.length > 1
      ? `${linePath} L${xAt(seasonPoints.length - 1)},${chart.top + plotH} L${xAt(0)},${chart.top + plotH} Z`
      : "";
  const yTicks = Array.from({ length: 5 }, (_, index) => yMin + ((yMax - yMin) / 4) * index);
  const peakIndex = seasonPoints.reduce(
    (best, item, index) => (item.points > (seasonPoints[best]?.points ?? -Infinity) ? index : best),
    0,
  );
  const activeIdx = hoverIndex !== null && seasonPoints[hoverIndex] ? hoverIndex : peakIndex;
  const tipPoint = seasonPoints[activeIdx] ?? null;
  const tipX = tipPoint ? xAt(activeIdx) : 0;
  const tipY = tipPoint ? yAt(tipPoint.points) : 0;
  const tipLeft = tipX > chart.width - 210;
  const tipLabel = tipPoint
    ? `${tipPoint.season}${tipPoint.team ? ` (${tipPoint.team})` : ""}: ${formatNumber(tipPoint.points, 1)} pts`
    : "";

  const seasonRows = showAllSeasons ? [...seasonPoints].reverse() : [...seasonPoints].reverse().slice(0, 8);

  return (
    <main className="le-page">
      <header className="le-header">
        <div className="le-brand">
          <div>
            <p>
              Stats Engine Simulator <span className="le-chip">Era Lab - Production</span>
            </p>
          </div>
        </div>

        <div className="le-presets" role="group" aria-label="Engine presets">
          <span>Engine Presets:</span>
          {ENGINE_PRESETS.map((preset, index) => (
            <button
              className={index === activePreset ? "is-active" : undefined}
              key={preset.name}
              onClick={() => setActivePreset(index)}
              type="button"
            >
              {preset.name}
            </button>
          ))}
        </div>

        <div className="le-header-actions">
          <button className="le-btn" onClick={resetAll} type="button">
            Reset Weights
          </button>
          <button className="le-btn" onClick={copyWeights} type="button">
            {copied ? "Copied" : "Copy Object"}
          </button>

          <select
            aria-label="Stats scoring scope"
            className="le-select"
            onChange={(event) => setScopeKey(event.target.value)}
            value={selectedScope.key}
          >
            {scopeOptions.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>

          <div className="le-picker">
            <button
              aria-expanded={pickerOpen}
              className="le-player-btn"
              onClick={() => setPickerOpen((open) => !open)}
              type="button"
            >
              <span className="le-avatar">{playerName.slice(0, 1)}</span>
              <span className="le-player-meta">
                <small>Active Player:</small>
                <strong>
                  {playerName} ({formatNumber(selectedScore.scoredSeasons, 0)} Seasons)
                </strong>
              </span>
              <span aria-hidden>v</span>
            </button>

            {pickerOpen ? (
              <div className="le-picker-menu" role="listbox">
                <input
                  aria-label="Search players"
                  autoFocus
                  onChange={(event) => setPlayerSearch(event.target.value)}
                  placeholder={playersLoading ? "Loading players..." : "Search NBA history"}
                  type="search"
                  value={playerSearch}
                />
                {playersError ? <p className="le-muted">Player API unavailable: {playersError}</p> : null}
                {pickerResults.map((player) => (
                  <button
                    aria-selected={activePlayer?.name === player.name}
                    className="le-option"
                    key={`${player.id ?? player.name}`}
                    onClick={() => selectPlayer(player)}
                    role="option"
                    type="button"
                  >
                    <span>{player.name}</span>
                    <small>{formatNumber(numberValue(player.legacy_points), 2)} LP</small>
                  </button>
                ))}
                {!playersLoading && !pickerResults.length ? <p className="le-muted">No players found.</p> : null}
              </div>
            ) : null}
          </div>

          <div className="le-sandbox">
            <small>Sandbox Mode:</small>
            <strong>Active - {players.length} Players</strong>
          </div>
        </div>
      </header>

      <div className="le-grid">
        {/* LEFT: baselines & weights */}
        <aside className="le-panel le-left" aria-label="Engine parameters and weights">
          <h2 className="le-title">Engine Parameters &amp; Weights</h2>

          <div className="le-card">
            <div className="le-card-head">
              <h3>Engine Baselines</h3>
              <button
                className="le-link"
                onClick={() => {
                  setWs48Baseline(defaultWs48Baseline);
                  setScalingFactor(defaultScalingFactor);
                }}
                type="button"
              >
                Reset
              </button>
            </div>
            <WeightSlider
              digits={3}
              label="WS/48 Baseline"
              max={0.25}
              min={0}
              onChange={setWs48Baseline}
              step={0.005}
              value={ws48Baseline}
            />
            <WeightSlider
              digits={0}
              label="Scaling Factor"
              max={600}
              min={50}
              onChange={setScalingFactor}
              step={5}
              value={scalingFactor}
            />
          </div>

          <div className="le-card-head le-weights-head">
            <h3 className="le-subtitle">Stat Weightings</h3>
            <div className="le-weights-actions">
              {editMode ? (
                <button className="le-link" onClick={() => setWeights(defaultWeights)} type="button">
                  Reset
                </button>
              ) : null}
              <button
                className={editMode ? "le-edit-btn is-active" : "le-edit-btn"}
                onClick={() => setEditMode((value) => !value)}
                type="button"
              >
                {editMode ? "Done" : "Edit"}
              </button>
            </div>
          </div>
          {editMode ? (
            <p className="le-legend">
              Type exact weights. Press Enter or click away to apply. Values are not capped by the slider range.
            </p>
          ) : null}

          {WEIGHT_GROUPS.map((group) => {
            const open = editMode || Boolean(openGroups[group.id]);

            return (
              <div className="le-card le-group" key={group.id}>
                <div className="le-group-head">
                  <button
                    aria-expanded={open}
                    className="le-group-toggle"
                    onClick={() => toggleGroup(group.id)}
                    type="button"
                  >
                    <span className="le-dot" style={{ background: GROUP_COLORS[group.id] }} />
                    <span>{group.title}</span>
                    <small>{group.keys.length} items</small>
                    <span aria-hidden className={open ? "le-caret is-open" : "le-caret"}>
                      v
                    </span>
                  </button>
                </div>
                {open ? (
                  <div className="le-group-body">
                    {group.keys.map((key) => {
                      const field = FIELD_BY_KEY.get(key);

                      if (!field) {
                        return null;
                      }

                      return (
                        <WeightSlider
                          digits={field.digits}
                          editing={editMode}
                          key={field.key}
                          label={field.label}
                          max={field.max}
                          min={field.min}
                          onChange={(value) => updateWeight(field.key, value)}
                          step={field.step}
                          value={weights[field.key]}
                        />
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </aside>

        {/* CENTER: analytics */}
        <section className="le-center" aria-label="Performance and engine analytics">
          <h2 className="le-title">Performance &amp; Engine Analytics</h2>

          <div className="le-stats" aria-live="polite">
            <StatCard label="Base Volume Index" value={formatNumber(selectedScore.averageBaseIndex, 3)}>
              <div className="le-segbar">
                {volumeTotals.map((part) => (
                  <span key={part.label} style={{ width: `${part.share * 100}%`, background: part.color }} />
                ))}
              </div>
              <p className="le-legend">
                {volumeTotals
                  .slice(0, 3)
                  .map((part) => `${part.label} ${Math.round(part.share * 100)}%`)
                  .join(" / ")}
              </p>
            </StatCard>

            <StatCard
              label="Efficiency Modifier"
              value={`${formatNumber(selectedScore.averageEfficiencyModifier, 3)}x`}
            >
              <p className="le-legend">
                TS Hybrid {formatSigned(selectedScore.componentAverages.tsHybrid, 3)}
                <br />
                WS/48 {formatSigned(selectedScore.componentAverages.ws, 3)}
              </p>
            </StatCard>

            <StatCard
              label="Scored Seasons"
              value={`${formatNumber(selectedScore.scoredSeasons, 0)} / ${formatNumber(selectedScore.totalSeasons, 0)}`}
            >
              <p className="le-legend">
                Scale: {formatNumber(scalingFactor, 0)} / Base: {formatNumber(ws48Baseline, 3)}
              </p>
            </StatCard>

            <StatCard label="Total Stats Score" tone="accent" value={formatNumber(selectedScore.points, 2)}>
              <span className="le-badge">
                {activeRank ? `Rank #${activeRank} Career` : selectedScope.label}
              </span>
            </StatCard>
          </div>

          <section className="le-card le-chart" aria-label="Season performance curve">
            <div className="le-card-head">
              <h3>{playerName} - Season-by-Season Stats Score</h3>
              <div className="le-chart-legend">
                <span>
                  <i style={{ background: "#2dd4a7" }} />
                  Season Score ({selectedScope.label})
                </span>
              </div>
            </div>
            {seasonPoints.length ? (
              <svg
                aria-label="Season stats score curve"
                className="le-svg"
                onMouseLeave={() => setHoverIndex(null)}
                onMouseMove={(event) => {
                  if (seasonPoints.length <= 1) {
                    setHoverIndex(0);
                    return;
                  }
                  const rect = event.currentTarget.getBoundingClientRect();
                  const x = ((event.clientX - rect.left) / rect.width) * chart.width;
                  const idx = clamp(Math.round(((x - chart.left) / plotW) * (seasonPoints.length - 1)), 0, seasonPoints.length - 1);
                  setHoverIndex(idx);
                }}
                viewBox={`0 0 ${chart.width} ${chart.height}`}
              >
                <defs>
                  <linearGradient id="se-area" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#2dd4a7" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#2dd4a7" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {yTicks.map((tick) => (
                  <g key={tick}>
                    <line
                      className="le-grid-line"
                      x1={chart.left}
                      x2={chart.width - chart.right}
                      y1={yAt(tick)}
                      y2={yAt(tick)}
                    />
                    <text className="le-axis" textAnchor="end" x={chart.left - 8} y={yAt(tick) + 4}>
                      {formatNumber(tick, 0)}
                    </text>
                  </g>
                ))}
                {seasonPoints.map((item, index) => {
                  const step = Math.max(1, Math.ceil(seasonPoints.length / 8));
                  if (index % step !== 0 && index !== seasonPoints.length - 1) {
                    return null;
                  }
                  return (
                    <text className="le-axis" key={`${item.season}:${index}`} textAnchor="middle" x={xAt(index)} y={chart.height - 14}>
                      {item.season}
                    </text>
                  );
                })}
                {areaPath ? <path d={areaPath} fill="url(#se-area)" /> : null}
                {seasonPoints.length > 1 ? (
                  <path d={linePath} fill="none" stroke="#2dd4a7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" />
                ) : null}
                {tipPoint ? (
                  <>
                    <line
                      stroke="rgba(255,255,255,0.25)"
                      strokeDasharray="4 5"
                      x1={tipX}
                      x2={tipX}
                      y1={chart.top}
                      y2={chart.top + plotH}
                    />
                    <circle cx={tipX} cy={tipY} fill="#2dd4a7" r="6" stroke="#0b1018" strokeWidth="3" />
                    <g transform={`translate(${tipLeft ? tipX - 12 : tipX + 12}, ${clamp(tipY - 30, chart.top, chart.top + plotH - 28)})`}>
                      <rect
                        fill="#121a27"
                        height="26"
                        rx="6"
                        stroke="rgba(255,255,255,0.12)"
                        width={tipLabel.length * 6.5 + 16}
                        x={tipLeft ? -(tipLabel.length * 6.5 + 16) : 0}
                      />
                      <text className="le-tip" x={tipLeft ? -(tipLabel.length * 6.5 + 8) : 8} y="17">
                        {tipLabel}
                      </text>
                    </g>
                  </>
                ) : null}
              </svg>
            ) : (
              <p className="le-muted">No scored seasons available for this selection.</p>
            )}
            <p className="le-legend">
              {tipPoint
                ? `Peak season: ${seasonPoints[peakIndex].season} (${formatNumber(seasonPoints[peakIndex].points, 2)} pts)`
                : "Select a player to inspect season trajectory."}
            </p>
          </section>

          <section className="le-card" aria-label="Selected player stat line">
            <div className="le-card-head">
              <h3>{playerName} - Averaged Stat Line ({selectedScope.label})</h3>
              {selectedScope.storedPoints ? (
                <span className="le-legend">Stored: {formatNumber(selectedScope.storedPoints, 2)}</span>
              ) : null}
            </div>
            <div className="se-statline">
              {STAT_LINE_FIELDS.map((field) => (
                <div className="se-statline-tile" key={field.key}>
                  <span>{field.label}</span>
                  <strong>{formatOptional(selectedScore.statLine[field.key], field.digits)}</strong>
                </div>
              ))}
            </div>
          </section>

          <section className="le-card" aria-label="Score component breakdown">
            <div className="le-card-head">
              <h3>Component Breakdown</h3>
            </div>
            <div className="se-comp-list">
              {componentRows.map((row) => {
                const percent = Math.min(100, (Math.abs(row.value) / maxComponent) * 100);

                return (
                  <div className="se-comp-row" key={row.label}>
                    <span>{row.label}</span>
                    <div className="se-comp-track">
                      <i
                        className={row.value < 0 ? "se-comp-bar is-neg" : "se-comp-bar"}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <strong>
                      {row.label.includes("TS") || row.label === "WS/48"
                        ? formatSigned(row.value, 4)
                        : formatNumber(row.value, 3)}
                    </strong>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="le-card" aria-label="Season scoring breakdown">
            <div className="le-card-head">
              <h3>{playerName} - Season-by-Season Breakdown</h3>
              {seasonPoints.length > 8 ? (
                <button className="le-link" onClick={() => setShowAllSeasons((value) => !value)} type="button">
                  {showAllSeasons ? "Show recent 8" : `Show all ${seasonPoints.length}`}
                </button>
              ) : null}
            </div>
            <table className="le-table">
              <thead>
                <tr>
                  <th>Season</th>
                  <th>Team</th>
                  <th>Base Index</th>
                  <th>Eff. Mod.</th>
                  <th>Total Score</th>
                </tr>
              </thead>
              <tbody>
                {seasonRows.length ? (
                  seasonRows.map((seasonScore, index) => (
                    <tr key={`${seasonScore.season}:${seasonScore.team}:${index}`}>
                      <td>{seasonScore.season}</td>
                      <td>{seasonScore.team || "-"}</td>
                      <td>{formatNumber(seasonScore.baseIndex, 3)}</td>
                      <td>{formatNumber(seasonScore.efficiencyModifier, 3)}x</td>
                      <td className="le-strong">{formatNumber(seasonScore.points, 2)} pts</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5}>No scored seasons.</td>
                  </tr>
                )}
              </tbody>
            </table>
            <p className="le-table-foot">
              Average Score: <strong>{formatNumber(selectedScore.points, 2)}</strong> | Scored Seasons:{" "}
              <strong>{formatNumber(selectedScore.scoredSeasons, 0)}</strong>
              {selectedScore.issueCount ? ` | Notes: ${selectedScore.issueCount}` : ""}
            </p>
          </section>

          <details className="le-card le-code">
            <summary>STATS_ENGINE_WEIGHTS object</summary>
            <pre>{weightsCode}</pre>
          </details>
        </section>

        {/* RIGHT: leaderboard */}
        <aside className="le-panel le-right" aria-label="Ranking sandbox and leaderboard">
          <h2 className="le-title">Ranking Sandbox &amp; Leaderboard</h2>
          <div className="le-search-row">
            <input
              aria-label="Search leaderboard"
              onChange={(event) => setLeaderboardSearch(event.target.value)}
              placeholder="Search players..."
              type="search"
              value={leaderboardSearch}
            />
            <button className="le-btn" onClick={() => setLeaderboardSearch("")} type="button">
              Recalculate
            </button>
          </div>

          <div className="le-lb-head">
            <span>Rank</span>
            <span>Player</span>
            <span>Base</span>
            <span>Eff.</span>
            <span>Total</span>
          </div>
          <ol className="le-lb">
            {playersLoading ? <li className="le-muted">Loading players...</li> : null}
            {visibleLeaderboard.rows.map((row) => {
              const isActive = row.player.name === playerName;

              return (
                <li key={`${row.player.id ?? row.player.name}-${row.rank}`}>
                  <button
                    className={isActive ? "le-row is-active" : "le-row"}
                    onClick={() => selectPlayer(row.player)}
                    type="button"
                  >
                    <span className={`le-rank${row.rank <= 3 ? " is-top" : ""}`}>#{row.rank}</span>
                    <span className="le-row-name">
                      <strong>{row.player.name}</strong>
                      <small>{formatNumber(row.score.scoredSeasons, 0)} Yrs</small>
                    </span>
                    <span>{formatNumber(row.score.averageBaseIndex, 2)}</span>
                    <span>{formatNumber(row.score.averageEfficiencyModifier, 2)}x</span>
                    <span className="le-row-total">{formatNumber(row.score.points, 2)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="le-lb-foot">
            Showing {visibleLeaderboard.rows.length} of {visibleLeaderboard.total} players - Preset:{" "}
            {ENGINE_PRESETS[activePreset].name}
          </p>
        </aside>
      </div>
    </main>
  );
}
