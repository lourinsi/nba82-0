"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ACCOLADE_WEIGHTS as BASE_ACCOLADE_WEIGHTS,
  applyBaseAccoladeWeights,
} from "../accoladeWeights";
import { getCachedPlayers, loadPlayers, requestApiJson } from "../apiClient";
import "./legacy-engine.css";

function createInitialWeights(): AccoladeValues {
  return { ...BASE_ACCOLADE_WEIGHTS };
}

type AccoladeKey = keyof typeof BASE_ACCOLADE_WEIGHTS;
type AccoladeValues = Record<AccoladeKey, number>;
type EngineParams = {
  descentExponent: number;
  descentNumerator: number;
  ascentMultiplier: number;
  densityBonusMultiplier: number;
};
type AccoladeField = {
  key: AccoladeKey;
  label: string;
  countDefault: number;
  maxCount: number;
  weightMax: number;
  weightStep?: number;
  countStep?: number;
  countDigits?: number;
};
type EngineField = {
  key: keyof EngineParams;
  label: string;
  min: number;
  max: number;
  step: number;
  digits: number;
};
type LegacyBreakdownItem = {
  key: AccoladeKey;
  label: string;
  count: number;
  countDigits: number;
  weight: number;
  weightDigits: number;
  basePoints: number;
};
type LegacyScore = {
  basePoints: number;
  breakdown: LegacyBreakdownItem[];
  seasons: number;
  descent: number;
  ascent: number;
  uShapeModifier: number;
  densityBonus: number;
  totalLegacyScore: number;
};
type LegacyEngineConfigPayload = {
  accoladeWeights?: Partial<AccoladeValues>;
  legacyEngineFactors?: Partial<EngineParams>;
};
type HistoryPlayer = {
  id?: string | number;
  name: string;
  legacy_points?: number;
  accolades?: Partial<Record<AccoladeKey, number | boolean | null>>;
};

const TEST_PLAYER_NAME = "Test Player";
const FALLBACK_ENGINE_PARAMS: EngineParams = {
  // Raised from 0.2 to 0.6 to make the drop-off over time aggressive
  descentExponent: 0.6, 
  // Raised to keep the base bonus significant at low seasons
  descentNumerator: 5.5, 
  // Lowered so longevity doesn't kick back in too early
  ascentMultiplier: 0.001, 
  densityBonusMultiplier: 0.1,
};

function sortHistoryPlayers(players: HistoryPlayer[]) {
  return [...players]
    .filter((historyPlayer) => historyPlayer.name)
    .sort(
      (a, b) =>
        numberValue(b.legacy_points) - numberValue(a.legacy_points) ||
        a.name.localeCompare(b.name),
    );
}

const ACCOLADE_FIELDS: AccoladeField[] = [
  { key: "mvp_count", label: "MVP", countDefault: 1, maxCount: 8, weightMax: 16 },
  { key: "estimated_mvp_count", label: "Retro MVP", countDefault: 0, maxCount: 8, weightMax: 16 },
  {
    key: "mvp_shares",
    label: "MVP Shares",
    countDefault: 0,
    maxCount: 15,
    weightMax: 16,
    countStep: 0.001,
    countDigits: 3,
  },
  {
    key: "estimated_mvp_shares",
    label: "Retro MVP Shares",
    countDefault: 0,
    maxCount: 10,
    weightMax: 16,
    countStep: 0.001,
    countDigits: 3,
  },
  { key: "aba_mvp_count", label: "ABA MVP", countDefault: 0, maxCount: 5, weightMax: 16 },
  {
    key: "aba_mvp_shares",
    label: "ABA MVP Shares",
    countDefault: 0,
    maxCount: 8,
    weightMax: 16,
    countStep: 0.001,
    countDigits: 3,
  },
  { key: "finals_mvp_count", label: "Finals MVP", countDefault: 1, maxCount: 8, weightMax: 16 },
  { key: "aba_playoffs_mvp_count", label: "ABA Playoff MVP", countDefault: 0, maxCount: 5, weightMax: 12 },
  { key: "estimated_finals_mvp_count", label: "Retro FMVP", countDefault: 0, maxCount: 8, weightMax: 12 },
  { key: "all_nba_1st", label: "All-NBA 1st", countDefault: 3, maxCount: 16, weightMax: 16 },
  { key: "all_nba_2nd", label: "All-NBA 2nd", countDefault: 2, maxCount: 16, weightMax: 14 },
  { key: "all_nba_3rd", label: "All-NBA 3rd", countDefault: 1, maxCount: 16, weightMax: 12 },
  { key: "aba_all_league_1st", label: "All-ABA 1st", countDefault: 0, maxCount: 8, weightMax: 14 },
  { key: "aba_all_league_2nd", label: "All-ABA 2nd", countDefault: 0, maxCount: 8, weightMax: 12 },
  { key: "championship_rings", label: "Rings", countDefault: 1, maxCount: 12, weightMax: 8 },
  { key: "aba_championship_rings", label: "ABA Champ", countDefault: 0, maxCount: 6, weightMax: 8 },
  { key: "dpoy_count", label: "DPOY", countDefault: 0, maxCount: 6, weightMax: 8 },
  { key: "estimated_dpoy_count", label: "Retro DPOY", countDefault: 0, maxCount: 15, weightMax: 8 },
  {
    key: "dpoy_shares",
    label: "DPOY Shares",
    countDefault: 0,
    maxCount: 10,
    weightMax: 8,
    countStep: 0.001,
    countDigits: 3,
  },
  {
    key: "estimated_dpoy_shares",
    label: "Retro DPOY Shares",
    countDefault: 0,
    maxCount: 15,
    weightMax: 8,
    countStep: 0.001,
    countDigits: 3,
  },
  { key: "all_def_1st", label: "All-Defense 1st", countDefault: 1, maxCount: 12, weightMax: 8 },
  { key: "all_def_2nd", label: "All-Defense 2nd", countDefault: 1, maxCount: 12, weightMax: 7 },
  { key: "aba_all_def_1st", label: "ABA All-Defense 1st", countDefault: 0, maxCount: 8, weightMax: 6 },
  { key: "aba_all_def_2nd", label: "ABA All-Defense 2nd", countDefault: 0, maxCount: 8, weightMax: 6 },
  { key: "scoring_titles", label: "Scoring Titles", countDefault: 1, maxCount: 12, weightMax: 8 },
  { key: "assist_titles", label: "Assist Titles", countDefault: 0, maxCount: 12, weightMax: 8 },
  { key: "rebound_titles", label: "Rebound Titles", countDefault: 0, maxCount: 12, weightMax: 7 },
  { key: "aba_scoring_titles", label: "ABA Scoring Titles", countDefault: 0, maxCount: 8, weightMax: 7 },
  { key: "aba_assist_titles", label: "ABA Assist Titles", countDefault: 0, maxCount: 8, weightMax: 7 },
  { key: "aba_rebound_titles", label: "ABA Rebound Titles", countDefault: 0, maxCount: 8, weightMax: 6 },
  { key: "three_point_titles", label: "3PT Titles", countDefault: 0, maxCount: 12, weightMax: 7 },
  { key: "steal_titles", label: "Steal Titles", countDefault: 0, maxCount: 12, weightMax: 6 },
  { key: "block_titles", label: "Block Titles", countDefault: 0, maxCount: 12, weightMax: 6 },
  { key: "all_star_mvp_count", label: "All-Star MVP", countDefault: 0, maxCount: 8, weightMax: 5 },
  { key: "aba_all_star_mvp_count", label: "ABA AS MVP", countDefault: 0, maxCount: 5, weightMax: 5 },
  { key: "three_point_contest_wins", label: "3PT Contest", countDefault: 0, maxCount: 5, weightMax: 5 },
  { key: "all_star_selections", label: "All-Star Selections", countDefault: 7, maxCount: 25, weightMax: 5 },
  { key: "aba_all_star_selections", label: "ABA All-Stars", countDefault: 0, maxCount: 10, weightMax: 5 },
  { key: "6moy", label: "Sixth Man", countDefault: 0, maxCount: 5, weightMax: 5 },
  { key: "most_improved", label: "Most Improved", countDefault: 0, maxCount: 3, weightMax: 5 },
  { key: "roy_won", label: "Rookie of the Year", countDefault: 0, maxCount: 1, weightMax: 5 },
  { key: "aba_rookie_of_year_count", label: "ABA ROY", countDefault: 0, maxCount: 1, weightMax: 5 },
  { key: "all_rookie_1st", label: "All-Rookie 1st", countDefault: 1, maxCount: 2, weightMax: 5 },
  { key: "all_rookie_2nd", label: "All-Rookie 2nd", countDefault: 0, maxCount: 2, weightMax: 5 },
  { key: "seasons_played", label: "Seasons Played", countDefault: 12, maxCount: 35, weightMax: 2 },
  {
    key: "games_started",
    label: "Games Started",
    countDefault: 720,
    maxCount: 1800,
    weightMax: 0.08,
    weightStep: 0.001,
  },
];

const ENGINE_FIELDS: EngineField[] = [
  { key: "descentExponent", label: "Descent Exponent", min: 0, max: 2.5, step: 0.01, digits: 2 },
  { key: "descentNumerator", label: "Descent Numerator", min: 0, max: 100, step: 0.05, digits: 2 },
  { key: "ascentMultiplier", label: "Ascent Multiplier", min: 0, max: 1.0, step: 0.0001, digits: 4 },
  { key: "densityBonusMultiplier", label: "Density Bonus Multiplier", min: 0, max: 8, step: 0.05, digits: 2 },
];

const PRESET_PROFILES: Array<{ name: string; accolades: Partial<AccoladeValues> }> = [
  {
    name: "Peak Monster",
    accolades: {
      mvp_count: 3,
      finals_mvp_count: 2,
      all_nba_1st: 6,
      all_nba_2nd: 1,
      championship_rings: 2,
      scoring_titles: 4,
      all_star_selections: 9,
      seasons_played: 9,
      games_started: 680,
    },
  },
  {
    name: "Longevity Star",
    accolades: {
      mvp_count: 1,
      finals_mvp_count: 1,
      all_nba_1st: 5,
      all_nba_2nd: 5,
      all_nba_3rd: 4,
      championship_rings: 2,
      all_def_1st: 3,
      all_star_selections: 17,
      seasons_played: 21,
      games_started: 1400,
    },
  },
  {
    name: "Two-Way Anchor",
    accolades: {
      dpoy_count: 3,
      all_nba_1st: 2,
      all_nba_2nd: 3,
      all_def_1st: 8,
      all_def_2nd: 2,
      rebound_titles: 2,
      block_titles: 2,
      all_star_selections: 11,
      seasons_played: 14,
      games_started: 910,
    },
  },
  {
    name: "Starter Compiler",
    accolades: {
      all_nba_3rd: 2,
      all_def_2nd: 2,
      all_star_selections: 5,
      seasons_played: 18,
      games_started: 1150,
    },
  },
];

function createDefaultPlayer(): AccoladeValues {
  return Object.fromEntries(ACCOLADE_FIELDS.map((field) => [field.key, field.countDefault])) as AccoladeValues;
}

function createDefaultWeights(): AccoladeValues {
  return createInitialWeights();
}

function legacyEngineFallbackParams(): EngineParams {
  return { ...FALLBACK_ENGINE_PARAMS };
}

function mergeAccoladeWeights(accoladeWeights: LegacyEngineConfigPayload["accoladeWeights"]) {
  const nextWeights = createDefaultWeights();

  for (const field of ACCOLADE_FIELDS) {
    const value = Number(accoladeWeights?.[field.key]);

    if (Number.isFinite(value)) {
      nextWeights[field.key] = value;
    }
  }

  return nextWeights;
}

function mergeEngineFactors(legacyEngineFactors: LegacyEngineConfigPayload["legacyEngineFactors"]) {
  const nextFactors = legacyEngineFallbackParams();

  for (const field of ENGINE_FIELDS) {
    const value = Number(legacyEngineFactors?.[field.key]);

    if (Number.isFinite(value)) {
      nextFactors[field.key] = value;
    }
  }

  return nextFactors;
}

function normalizeFieldCount(field: AccoladeField, rawValue: number) {
  const clamped = clamp(rawValue, 0, field.maxCount);
  const step = field.countStep ?? 1;

  if (step < 1) {
    const digits = field.countDigits ?? 3;
    return Number(clamped.toFixed(digits));
  }

  return Math.round(clamped);
}

function playerAccoladesToInput(historyPlayer: HistoryPlayer): AccoladeValues {
  return Object.fromEntries(
    ACCOLADE_FIELDS.map((field) => {
      const rawValue = numberValue(historyPlayer.accolades?.[field.key]);

      return [field.key, normalizeFieldCount(field, rawValue)];
    }),
  ) as AccoladeValues;
}

function numberValue(value: unknown) {
  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }

  return Number.isFinite(Number(value)) ? Number(value) : 0;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function calculateLegacyScore(
  accolades: Partial<AccoladeValues>,
  weights: AccoladeValues,
  params: EngineParams,
): LegacyScore {
  let basePoints = 0;
  const breakdown: LegacyBreakdownItem[] = [];

  for (const field of ACCOLADE_FIELDS) {
    const count = numberValue(accolades[field.key]);
    const weight = numberValue(weights[field.key]);
    const fieldPoints = count * weight;

    basePoints += fieldPoints;

    if (count > 0 || fieldPoints !== 0) {
      breakdown.push({
        key: field.key,
        label: field.label,
        count,
        countDigits: field.countDigits ?? 0,
        weight,
        weightDigits: field.key === "games_started" ? 3 : 2,
        basePoints: fieldPoints,
      });
    }
  }

  breakdown.sort((a, b) => b.basePoints - a.basePoints || b.count - a.count || a.label.localeCompare(b.label));

  const seasonsPlayed = numberValue(accolades.seasons_played);
  const seasons = Math.max(seasonsPlayed, 1);
  const descent = params.descentNumerator / Math.pow(seasons, params.descentExponent);
  const ascent = params.ascentMultiplier * seasons;
  const uShapeModifier = descent + ascent;
  const densityBonus = basePoints * uShapeModifier * params.densityBonusMultiplier;
  const totalLegacyScore = basePoints + densityBonus;

  return {
    basePoints,
    breakdown,
    seasons,
    descent,
    ascent,
    uShapeModifier,
    densityBonus,
    totalLegacyScore,
  };
}

function curveModifier(seasons: number, params: EngineParams) {
  const descent = params.descentNumerator / Math.pow(seasons, params.descentExponent);
  const ascent = params.ascentMultiplier * seasons;

  return descent + ascent;
}

function formatNumber(value: number, digits = 2) {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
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

function weightStep(field: AccoladeField) {
  return field.weightStep ?? (field.key === "games_started" ? 0.001 : 0.05);
}

function weightsObjectString(weights: AccoladeValues) {
  const lines = Object.entries(weights).map(([key, value]) => {
    const objectKey = /^[a-zA-Z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);

    return `  ${objectKey}: ${trimNumber(value)},`;
  });

  return `const ACCOLADE_WEIGHTS = {\n${lines.join("\n")}\n};`;
}


type WeightGroup = {
  id: string;
  title: string;
  icon: string;
  keys: AccoladeKey[];
};

const ABA_RETRO_KEYS = ACCOLADE_FIELDS.filter(
  (field) => field.key.startsWith("aba_") || field.key.startsWith("estimated_"),
).map((field) => field.key);

const WEIGHT_GROUPS: WeightGroup[] = [
  {
    id: "hardware",
    title: "Hardware & Peak Awards",
    icon: "TR",
    keys: ["finals_mvp_count", "mvp_count", "mvp_shares", "dpoy_count", "dpoy_shares"],
  },
  {
    id: "teams",
    title: "All-NBA, Defense & Rookie Teams",
    icon: "TM",
    keys: ["all_nba_1st", "all_nba_2nd", "all_nba_3rd", "all_def_1st", "all_def_2nd", "all_rookie_1st", "all_rookie_2nd"],
  },
  {
    id: "stats",
    title: "Stat Titles",
    icon: "ST",
    keys: ["scoring_titles", "assist_titles", "rebound_titles", "three_point_titles", "steal_titles", "block_titles"],
  },
  {
    id: "misc",
    title: "Rings, All-Star & Miscellaneous",
    icon: "RG",
    keys: [
      "championship_rings",
      "all_star_selections",
      "all_star_mvp_count",
      "three_point_contest_wins",
      "6moy",
      "most_improved",
      "roy_won",
      "seasons_played",
      "games_started",
    ],
  },
  { id: "aba", title: "ABA & Retro Awards", icon: "AB", keys: ABA_RETRO_KEYS },
];

const GROUP_BY_KEY = new Map<AccoladeKey, string>(
  WEIGHT_GROUPS.flatMap((group) => group.keys.map((key) => [key, group.id] as [AccoladeKey, string])),
);
const FIELD_BY_KEY = new Map<AccoladeKey, AccoladeField>(ACCOLADE_FIELDS.map((field) => [field.key, field]));
const GROUP_COLORS: Record<string, string> = {
  hardware: "#2dd4a7",
  teams: "#4f8cff",
  stats: "#f5b942",
  misc: "#a78bfa",
  aba: "#f472b6",
};

type EnginePreset = {
  name: string;
  engine: (base: EngineParams) => EngineParams;
  groupScale?: Partial<Record<string, number>>;
};

const ENGINE_PRESETS: EnginePreset[] = [
  { name: "Balanced (Default)", engine: (base) => base },
  {
    name: "Peak Dominance",
    engine: (base) => ({
      ...base,
      descentExponent: base.descentExponent * 1.3,
      ascentMultiplier: base.ascentMultiplier * 0.5,
    }),
  },
  {
    name: "Longevity Heavy",
    engine: (base) => ({
      ...base,
      descentExponent: base.descentExponent * 0.6,
      ascentMultiplier: Math.max(base.ascentMultiplier * 6, 0.006),
    }),
  },
  { name: "Hardware Heavy", engine: (base) => base, groupScale: { hardware: 1.35, teams: 1.1, misc: 0.9 } },
];

const LEADERBOARD_LIMIT = 25;

function ordinal(value: number) {
  return `#${value}`;
}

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
    const next = clamp(numberValue(Number(raw)), min, max);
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

export default function LegacyEnginePage() {
  const [defaultWeights, setDefaultWeights] = useState<AccoladeValues>(createDefaultWeights);
  const [engineDefaults, setEngineDefaults] = useState<EngineParams>(legacyEngineFallbackParams);
  const [weights, setWeights] = useState<AccoladeValues>(createDefaultWeights);
  const [player, setPlayer] = useState<AccoladeValues>(createDefaultPlayer);
  const [engine, setEngine] = useState<EngineParams>(legacyEngineFallbackParams);
  const [historyPlayers, setHistoryPlayers] = useState<HistoryPlayer[]>([]);
  const [playersLoading, setPlayersLoading] = useState(false);
  const [playersError, setPlayersError] = useState<string | null>(null);
  const [playerSearch, setPlayerSearch] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedHistoryPlayer, setSelectedHistoryPlayer] = useState<HistoryPlayer | null>(null);
  const [copied, setCopied] = useState(false);
  const [leaderboardSearch, setLeaderboardSearch] = useState("");
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ hardware: true });
  const [includeAba, setIncludeAba] = useState(true);
  const [showAllBreakdown, setShowAllBreakdown] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [activePreset, setActivePreset] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  const playerName = selectedHistoryPlayer?.name ?? TEST_PLAYER_NAME;

  const effectiveWeights = useMemo(() => {
    const preset = ENGINE_PRESETS[activePreset];
    const next = { ...weights };

    for (const field of ACCOLADE_FIELDS) {
      const group = GROUP_BY_KEY.get(field.key);
      let scale = group ? preset.groupScale?.[group] ?? 1 : 1;

      if (group === "aba" && !includeAba) {
        scale = 0;
      }

      next[field.key] = weights[field.key] * scale;
    }

    return next;
  }, [activePreset, includeAba, weights]);

  const effectiveEngine = useMemo(() => ENGINE_PRESETS[activePreset].engine(engine), [activePreset, engine]);

  const score = useMemo(
    () => calculateLegacyScore(player, effectiveWeights, effectiveEngine),
    [effectiveEngine, player, effectiveWeights],
  );

  const groupTotals = useMemo(() => {
    const totals: Record<string, number> = {};

    for (const item of score.breakdown) {
      const group = GROUP_BY_KEY.get(item.key) ?? "misc";
      totals[group] = (totals[group] ?? 0) + item.basePoints;
    }

    return totals;
  }, [score.breakdown]);

  const curve = useMemo(() => {
    const points = Array.from({ length: 35 }, (_, index) => ({
      season: index + 1,
      modifier: curveModifier(index + 1, effectiveEngine),
    }));
    const values = points.map((point) => point.modifier);
    const low = points.reduce((best, point) => (point.modifier < best.modifier ? point : best), points[0]);

    return { points, min: Math.min(...values), max: Math.max(...values), low };
  }, [effectiveEngine]);

  const leaderboard = useMemo(() => {
    const rows = historyPlayers.map((historyPlayer) => {
      const rowScore = calculateLegacyScore(playerAccoladesToInput(historyPlayer), effectiveWeights, effectiveEngine);

      return { name: historyPlayer.name, source: historyPlayer, score: rowScore, custom: false };
    });

    if (!selectedHistoryPlayer) {
      rows.push({ name: TEST_PLAYER_NAME, source: null as unknown as HistoryPlayer, score, custom: true });
    }

    rows.sort((a, b) => b.score.totalLegacyScore - a.score.totalLegacyScore || a.name.localeCompare(b.name));

    return rows.map((row, index) => ({ ...row, rank: index + 1 }));
  }, [effectiveEngine, effectiveWeights, historyPlayers, score, selectedHistoryPlayer]);

  const activeRank = leaderboard.find((row) => row.name === playerName)?.rank ?? null;

  const visibleLeaderboard = useMemo(() => {
    const query = normalizeSearchValue(leaderboardSearch);
    const filtered = query ? leaderboard.filter((row) => normalizeSearchValue(row.name).includes(query)) : leaderboard;

    return { rows: filtered.slice(0, LEADERBOARD_LIMIT), total: filtered.length };
  }, [leaderboard, leaderboardSearch]);

  const pickerResults = useMemo(() => {
    const query = normalizeSearchValue(playerSearch);
    const matches = query
      ? historyPlayers.filter((historyPlayer) => normalizeSearchValue(historyPlayer.name).includes(query))
      : historyPlayers;

    return matches.slice(0, 10);
  }, [historyPlayers, playerSearch]);

  const weightsCode = useMemo(() => weightsObjectString(weights), [weights]);

  useEffect(() => {
    let active = true;

    async function loadLegacyEngineConfig() {
      try {
        const config = await requestApiJson<LegacyEngineConfigPayload>("/api/legacy-engine-config");
        applyBaseAccoladeWeights(config.accoladeWeights as Record<string, number> | undefined);
        const nextWeights = mergeAccoladeWeights(config.accoladeWeights);
        const nextEngineDefaults = mergeEngineFactors(config.legacyEngineFactors);

        if (!active) {
          return;
        }

        setDefaultWeights(nextWeights);
        setWeights(nextWeights);
        setEngineDefaults(nextEngineDefaults);
        setEngine(nextEngineDefaults);
      } catch {
        // Keep local fallback values if the API is unavailable.
      }
    }

    loadLegacyEngineConfig();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadHistoryPlayers() {
      try {
        const cachedPlayers = getCachedPlayers<HistoryPlayer>();

        setPlayersLoading(!cachedPlayers);
        setPlayersError(null);

        const players = cachedPlayers ?? (await loadPlayers<HistoryPlayer>());
        const sortedPlayers = sortHistoryPlayers(players);

        if (active) {
          setHistoryPlayers(sortedPlayers);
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

    loadHistoryPlayers();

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

  async function copyWeights() {
    try {
      await navigator.clipboard.writeText(weightsCode);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  function updateWeight(key: AccoladeKey, value: number) {
    setWeights((current) => ({ ...current, [key]: value }));
  }

  function updateEngine(key: keyof EngineParams, value: number) {
    setEngine((current) => ({ ...current, [key]: value }));
  }

  function selectHistoryPlayer(historyPlayer: HistoryPlayer) {
    setSelectedHistoryPlayer(historyPlayer);
    setPlayer(playerAccoladesToInput(historyPlayer));
    setPlayerSearch("");
    setPickerOpen(false);
  }

  function resetPlayer() {
    setSelectedHistoryPlayer(null);
    setPlayer(createDefaultPlayer());
    setPlayerSearch("");
    setPickerOpen(false);
  }

  function resetAll() {
    setWeights(defaultWeights);
    setEngine(engineDefaults);
    setActivePreset(0);
    setIncludeAba(true);
  }

  function toggleGroup(id: string) {
    setOpenGroups((current) => ({ ...current, [id]: !current[id] }));
  }

  // Chart geometry
  const chart = { width: 760, height: 300, left: 52, right: 20, top: 20, bottom: 38 };
  const plotW = chart.width - chart.left - chart.right;
  const plotH = chart.height - chart.top - chart.bottom;
  const yPad = (curve.max - curve.min) * 0.12 || 0.1;
  const yMin = curve.min - yPad;
  const yMax = curve.max + yPad;
  const xAt = (season: number) => chart.left + ((season - 1) / 34) * plotW;
  const yAt = (modifier: number) => chart.top + (1 - (modifier - yMin) / (yMax - yMin)) * plotH;
  const linePath = curve.points
    .map((point, index) => `${index ? "L" : "M"}${xAt(point.season).toFixed(1)},${yAt(point.modifier).toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L${xAt(35)},${chart.top + plotH} L${xAt(1)},${chart.top + plotH} Z`;
  const markerSeason = clamp(Math.round(score.seasons), 1, 35);
  const markerPoint = curve.points[markerSeason - 1];
  const hoverPoint = hover ? curve.points[hover - 1] : null;
  const tipPoint = hoverPoint ?? markerPoint;
  const tipX = xAt(tipPoint.season);
  const tipY = yAt(tipPoint.modifier);
  const tipLeft = tipX > chart.width - 190;
  const tipLabel = hoverPoint
    ? `${hoverPoint.season} seasons, ${formatNumber(hoverPoint.modifier, 4)}x`
    : `${playerName} (${markerSeason} seasons, ${formatNumber(markerPoint.modifier, 4)}x)`;
  const yTicks = Array.from({ length: 5 }, (_, index) => yMin + ((yMax - yMin) / 4) * index);

  const breakdownRows = showAllBreakdown ? score.breakdown : score.breakdown.slice(0, 8);
  const totalAwards = score.breakdown.reduce(
    (sum, item) => sum + (item.key === "seasons_played" || item.key === "games_started" ? 0 : item.count),
    0,
  );

  return (
    <main className="le-page">
      <header className="le-header">
        <div className="le-brand">
          <Link className="le-logo" href="/" aria-label="Back to 82-0">
            <img src="/logo.svg" alt="82-0" />
          </Link>
          <div>
            <p>
              Legacy Engine Simulator <span className="le-chip">v2.1 - Production</span>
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
                  {playerName} ({formatNumber(score.seasons, 0)} Seasons)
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
                <button
                  aria-selected={!selectedHistoryPlayer}
                  className="le-option"
                  onClick={resetPlayer}
                  role="option"
                  type="button"
                >
                  <span>{TEST_PLAYER_NAME}</span>
                  <small>Custom profile</small>
                </button>
                {playersError ? <p className="le-muted">Player API unavailable: {playersError}</p> : null}
                {pickerResults.map((historyPlayer) => (
                  <button
                    aria-selected={selectedHistoryPlayer?.name === historyPlayer.name}
                    className="le-option"
                    key={`${historyPlayer.id ?? historyPlayer.name}`}
                    onClick={() => selectHistoryPlayer(historyPlayer)}
                    role="option"
                    type="button"
                  >
                    <span>{historyPlayer.name}</span>
                    <small>{formatNumber(numberValue(historyPlayer.accolades?.seasons_played), 0)} yrs</small>
                  </button>
                ))}
                {!playersLoading && !pickerResults.length ? <p className="le-muted">No players found.</p> : null}
              </div>
            ) : null}
          </div>

          <div className="le-sandbox">
            <small>Sandbox Mode:</small>
            <strong>Active - {historyPlayers.length} Players</strong>
          </div>
        </div>
      </header>

      <div className="le-grid">
        {/* LEFT: parameters */}
        <aside className="le-panel le-left" aria-label="Engine parameters and weights">
          <h2 className="le-title">Engine Parameters &amp; Weights</h2>

          <div className="le-card">
            <div className="le-card-head">
              <h3>U-Shape Curve Factors</h3>
              <button className="le-link" onClick={() => setEngine(engineDefaults)} type="button">
                Reset
              </button>
            </div>
            {ENGINE_FIELDS.map((field) => (
              <WeightSlider
                digits={field.digits}
                key={field.key}
                label={field.label.replace(" Multiplier", " Mult.")}
                max={field.max}
                min={field.min}
                onChange={(value) => updateEngine(field.key, value)}
                step={field.step}
                value={engine[field.key]}
              />
            ))}
          </div>

          <div className="le-card-head le-weights-head">
            <h3 className="le-subtitle">Accolade Weightings</h3>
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
            <p className="le-legend">Type exact weights. Press Enter or click away to apply. Values are not capped by the slider range.</p>
          ) : null}
          {WEIGHT_GROUPS.map((group) => {
            const open = editMode || Boolean(openGroups[group.id]);
            const isAba = group.id === "aba";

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
                  {isAba ? (
                    <label className="le-switch" title="Include ABA & Retro awards in scoring">
                      <input checked={includeAba} onChange={(event) => setIncludeAba(event.target.checked)} type="checkbox" />
                      <span />
                    </label>
                  ) : null}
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
                          digits={key === "games_started" ? 3 : 2}
                          key={key}
                          editing={editMode}
                          label={field.label}
                          max={field.weightMax}
                          min={0}
                          onChange={(value) => updateWeight(key, value)}
                          step={weightStep(field)}
                          value={weights[key]}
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
            <StatCard label="Base Accolade Points" value={formatNumber(score.basePoints, 2)}>
              <div className="le-segbar">
                {WEIGHT_GROUPS.map((group) => {
                  const share = score.basePoints > 0 ? Math.max(groupTotals[group.id] ?? 0, 0) / score.basePoints : 0;

                  return share > 0 ? (
                    <span key={group.id} style={{ width: `${share * 100}%`, background: GROUP_COLORS[group.id] }} />
                  ) : null;
                })}
              </div>
              <p className="le-legend">
                {WEIGHT_GROUPS.filter((group) => (groupTotals[group.id] ?? 0) > 0)
                  .slice(0, 3)
                  .map(
                    (group) =>
                      `${group.title.split(" ")[0].replace(",", "")} ${Math.round(
                        ((groupTotals[group.id] ?? 0) / (score.basePoints || 1)) * 100,
                      )}%`,
                  )
                  .join(" / ")}
              </p>
            </StatCard>
            <StatCard label="U-Shape Modifier" value={`${formatNumber(score.uShapeModifier, 4)}x`}>
              <p className="le-legend">
                Seasons: {formatNumber(score.seasons, 0)}
                <br />
                Descent {formatNumber(score.descent, 3)} / Ascent {formatNumber(score.ascent, 3)}
              </p>
            </StatCard>
            <StatCard label="Density Bonus" value={`+${formatNumber(score.densityBonus, 2)} pts`}>
              <p className="le-legend">
                Density: {formatNumber(score.basePoints / score.seasons, 2)} pts/season
              </p>
            </StatCard>
            <StatCard label="Total Legacy Score" tone="accent" value={formatNumber(score.totalLegacyScore, 2)}>
              <span className="le-badge">{activeRank ? `Rank ${ordinal(activeRank)} All-Time` : "Unranked"}</span>
            </StatCard>
          </div>

          <section className="le-card le-chart" aria-label="U-shape curve">
            <div className="le-card-head">
              <h3>U-Shape Curve: Penalty &amp; Longevity Multiplier</h3>
              <div className="le-chart-legend">
                <span>
                  <i style={{ background: "#2dd4a7" }} />
                  Peak Density Zone
                </span>
                <span>
                  <i style={{ background: "#7c7cf5" }} />
                  Longevity Ascent
                </span>
              </div>
            </div>
            <svg
              aria-label="U-shape modifier curve"
              className="le-svg"
              onMouseLeave={() => setHover(null)}
              onMouseMove={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                const x = ((event.clientX - rect.left) / rect.width) * chart.width;
                setHover(clamp(Math.round(((x - chart.left) / plotW) * 34) + 1, 1, 35));
              }}
              viewBox={`0 0 ${chart.width} ${chart.height}`}
            >
              <defs>
                <linearGradient id="le-area" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#2dd4a7" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#2dd4a7" stopOpacity="0" />
                </linearGradient>
              </defs>
              {yTicks.map((tick) => (
                <g key={tick}>
                  <line className="le-grid-line" x1={chart.left} x2={chart.width - chart.right} y1={yAt(tick)} y2={yAt(tick)} />
                  <text className="le-axis" textAnchor="end" x={chart.left - 8} y={yAt(tick) + 4}>
                    {formatNumber(tick, 2)}
                  </text>
                </g>
              ))}
              {[1, 5, 10, 15, 20, 25, 30, 35].map((season) => (
                <text className="le-axis" key={season} textAnchor="middle" x={xAt(season)} y={chart.height - 16}>
                  {season}
                </text>
              ))}
              <text className="le-axis" textAnchor="middle" x={chart.left + plotW / 2} y={chart.height - 2}>
                Seasons Played (1 to 35)
              </text>
              <path d={areaPath} fill="url(#le-area)" />
              <path d={linePath} fill="none" stroke="#2dd4a7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" />
              <line
                stroke="rgba(255,255,255,0.25)"
                strokeDasharray="4 5"
                x1={xAt(markerPoint.season)}
                x2={xAt(markerPoint.season)}
                y1={chart.top}
                y2={chart.top + plotH}
              />
              <circle cx={xAt(markerPoint.season)} cy={yAt(markerPoint.modifier)} fill="#2dd4a7" r="6" stroke="#0b1018" strokeWidth="3" />
              {hoverPoint ? <circle cx={tipX} cy={tipY} fill="#fff" r="4" /> : null}
              <g transform={`translate(${tipLeft ? tipX - 12 : tipX + 12}, ${clamp(tipY - 30, chart.top, chart.top + plotH - 28)})`}>
                <rect
                  fill="#121a27"
                  height="26"
                  rx="6"
                  stroke="rgba(255,255,255,0.12)"
                  width={tipLabel.length * 6.4 + 16}
                  x={tipLeft ? -(tipLabel.length * 6.4 + 16) : 0}
                />
                <text className="le-tip" x={tipLeft ? -(tipLabel.length * 6.4 + 8) : 8} y="17">
                  {tipLabel}
                </text>
              </g>
            </svg>
            <p className="le-legend">
              Curve low {formatNumber(curve.low.modifier, 4)}x at {curve.low.season} seasons
            </p>
          </section>

          <section className="le-card" aria-label="Accolade point breakdown">
            <div className="le-card-head">
              <h3>{playerName} - Accolade Point Breakdown</h3>
              {score.breakdown.length > 8 ? (
                <button className="le-link" onClick={() => setShowAllBreakdown((value) => !value)} type="button">
                  {showAllBreakdown ? "Show top 8" : `Show all ${score.breakdown.length}`}
                </button>
              ) : null}
            </div>
            <table className="le-table">
              <thead>
                <tr>
                  <th>Accolade Type</th>
                  <th>Count</th>
                  <th>Weight</th>
                  <th>Total Points</th>
                </tr>
              </thead>
              <tbody>
                {breakdownRows.length ? (
                  breakdownRows.map((item) => (
                    <tr key={item.key}>
                      <td>
                        <span className="le-dot" style={{ background: GROUP_COLORS[GROUP_BY_KEY.get(item.key) ?? "misc"] }} />
                        {item.label}
                      </td>
                      <td>{formatNumber(item.count, item.countDigits)}</td>
                      <td>{formatNumber(item.weight, item.weightDigits)}</td>
                      <td className="le-strong">{formatNumber(item.basePoints, 2)} pts</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4}>No active accolades for current profile.</td>
                  </tr>
                )}
              </tbody>
            </table>
            <p className="le-table-foot">
              Total Base Points: <strong>{formatNumber(score.basePoints, 2)}</strong> | Total Accumulated Awards:{" "}
              <strong>{formatNumber(totalAwards, 0)}</strong>
            </p>
          </section>

          <details className="le-card le-code">
            <summary>ACCOLADE_WEIGHTS object</summary>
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
            <span>Mod.</span>
            <span>Total</span>
          </div>
          <ol className="le-lb">
            {playersLoading ? <li className="le-muted">Loading players...</li> : null}
            {visibleLeaderboard.rows.map((row) => {
              const isActive = row.name === playerName;

              return (
                <li key={`${row.name}-${row.rank}`}>
                  <button
                    className={isActive ? "le-row is-active" : "le-row"}
                    disabled={row.custom}
                    onClick={() => selectHistoryPlayer(row.source)}
                    type="button"
                  >
                    <span className={`le-rank${row.rank <= 3 ? " is-top" : ""}`}>#{row.rank}</span>
                    <span className="le-row-name">
                      <strong>{row.name}</strong>
                      <small>{formatNumber(row.score.seasons, 0)} Yrs</small>
                    </span>
                    <span>{formatNumber(row.score.basePoints, 2)}</span>
                    <span>{formatNumber(row.score.uShapeModifier, 2)}x</span>
                    <span className="le-row-total">{formatNumber(row.score.totalLegacyScore, 2)}</span>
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
