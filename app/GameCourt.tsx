"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, DragEvent, FormEvent } from "react";
import {
  ACHIEVEMENT_TITLE_BY_ID,
  RESULT_BADGE_META_BY_ID as COURT_BADGE_META_BY_ID,
} from "./achievementMeta";
import { syncAccoladeWeightsFromApi, useAccoladeWeightsVersion } from "./accoladeWeights";
import { getCachedPlayers, loadApiJson, loadPlayers as loadCachedPlayers } from "./apiClient";
import { teamThemeStyle } from "./all-time/teamStyles";
import {
  ADMIN_SESSION_CHANGE_EVENT,
  adjustedStatsSnapshot,
  colorModeSnapshot,
  dispatchAdminSessionChanged,
  requestHowToOpen,
  setGameHeaderState,
  setStoredLightMode,
  subscribeToAdjustedStats,
  subscribeToColorMode,
  subscribeToGameHeaderAction,
  type GameHeaderAction,
} from "./clientPreferences";
import {
  FIRST_GAME_TIP_INDEX,
  GAME_TIPS,
  nextRotatingGameTipIndex,
  randomRotatingGameTipIndex,
  type GameTip,
} from "./gameTips";
import MobileGameFooter, {
  type MobileGameFooterNavItem,
  type MobileGameFooterSlot,
} from "./MobileGameFooter";
import type { HowToOverlayContent } from "./howToContent";

export type Position = "PG" | "SG" | "SF" | "PF" | "C";

export type Accolades = {
  mvp_count: number;
  estimated_mvp_count?: number;
  mvp_shares?: number;
  estimated_mvp_shares?: number;
  aba_mvp_shares?: number;
  finals_mvp_count: number;
  estimated_finals_mvp_count?: number;
  dpoy_count: number;
  estimated_dpoy_count?: number;
  dpoy_shares?: number;
  estimated_dpoy_shares?: number;
  roy_won: boolean;
  championship_rings: number;
  most_improved?: number;
  "6moy"?: number;
  olympic_gold_medals?: number;
  olympic_silver_medals?: number;
  olympic_bronze_medals?: number;
  top_3_mvp: number;
  top_10_mvp: number;
  top_3_dpoy: number;
  all_nba_1st: number;
  all_nba_2nd: number;
  all_nba_3rd: number;
  all_def_1st: number;
  all_def_2nd: number;
  all_rookie_1st?: number;
  all_rookie_2nd?: number;
  all_star_selections: number;
  all_star_mvp_count?: number;
  seasons_played: number;
  scoring_titles: number;
  assist_titles: number;
  rebound_titles: number;
  aba_mvp_count?: number;
  aba_playoffs_mvp_count?: number;
  aba_all_league_1st?: number;
  aba_all_league_2nd?: number;
  aba_all_def_1st?: number;
  aba_all_def_2nd?: number;
  aba_all_star_selections?: number;
  aba_all_star_mvp_count?: number;
  aba_rookie_of_year_count?: number;
  aba_championship_rings?: number;
  aba_scoring_titles?: number;
  aba_assist_titles?: number;
  aba_rebound_titles?: number;
  three_point_titles?: number;
  steal_titles: number;
  block_titles: number;
  three_point_contest_wins?: number;
  games_started?: number;
};
export type ScoringAccolades = Omit<Accolades, "roy_won"> & { roy_won: boolean | number };

export type ClassicStatKey = "ppg" | "rpg" | "apg" | "spg" | "bpg" | "ts_pct" | "ws_48";
export type ClassicStatLine = Partial<Record<ClassicStatKey, number | null>>;
export type CareerSeason = Partial<TeamEra> & {
  season?: string | number | null;
  games_played?: number | string | null;
  games_started?: number | string | null;
  minutes?: number | string | null;
  mpg?: number | string | null;
  ppg?: number | string | null;
  rpg?: number | string | null;
  apg?: number | string | null;
  spg?: number | string | null;
  bpg?: number | string | null;
  per100_pts?: number | string | null;
  per100_reb?: number | string | null;
  per100_ast?: number | string | null;
  per100_ppg?: number | string | null;
  per100_rpg?: number | string | null;
  per100_apg?: number | string | null;
  team_pace?: number | string | null;
  ts_pct?: number | string | null;
  ts_plus?: number | string | null;
  ows?: number | string | null;
  dws?: number | string | null;
  ws_48?: number | string | null;
  ws_per_48?: number | string | null;
};
export type AwardRow = {
  season?: string | number | null;
  team?: string | null;
  original_team?: string | null;
  source_league?: "ABA" | "NBA" | null;
  team_name?: string | null;
  franchise_group?: string | null;
  is_aba_only_team?: boolean | null;
  description?: string | null;
  all_nba_team_number?: string | number | null;
};

export type Player = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  bref_id?: string | null;
  brefId?: string | null;
  fallbackImageUrl?: string | null;
  headshotUrl?: string | null;
  imageUrl?: string | null;
  legacy_points?: number; // Career all-time score.
  photoUrl?: string | null;
  portraitUrl?: string | null;
  classic_points_by_team_era?: ClassicPointBlock[];
  career_seasons?: CareerSeason[];
  awards_raw?: AwardRow[];
  goat_rank?: number | null; // Bleacher Report GOAT ranking (1-100)
  goat_score?: number; // Bleacher Report GOAT score (101-rank)
  positions: Position[];
  primary_position: Position;
  current_team: string | null;
  teams: string[];
  eras: string[];
  team_eras?: TeamEra[];
  accolades: Accolades;
};

export type TeamEra = { team: string; era: string };
export type ClassicPointBlock = TeamEra & {
  points?: number;
  stats?: ClassicStatLine;
  accolades?: Accolades;
  scoringAccolades?: ScoringAccolades;
};
export type DraftSelection = TeamEra & { eraLabel: string };
export type LineupSlot = {
  player: Player;
  selection: DraftSelection;
};
type Lineup = Partial<Record<Position, LineupSlot>>;
export type Achievement = { id: string; value: string; label: string; title?: string; scoreValue?: number };
export type AchievementDisplay = {
  id: string;
  label: string;
  count: (player: Player) => number;
  value?: (player: Player) => string;
  sortValue?: (player: Player) => number;
  weight: number;
};
export type StatDisplay = {
  id: ClassicStatKey;
  label: string;
};
type PlacementStatus = "blocked" | "move" | "same" | "swap";
export type SeasonTier = {
  minScore: number;
  minWins: number;
  maxWins: number;
  fixedLosses?: number;
  tier: string;
  description: string;
};
export type SeasonProjection = {
  score: number;
  wins: number;
  losses: number;
  tier: string;
  description: string;
};
type ResultPlayer = {
  position: Position;
  player: {
    id: string;
    name: string;
    displayName?: string;
  };
  selection: DraftSelection;
  scoreContribution: number;
  achievements: Achievement[];
  originalAchievements?: Achievement[];
  adjustedAchievements?: Achievement[];
  positionBonus?: PositionBonus;
};
export type PositionBonus = {
  multiplier: number;
  points: number;
};
type GameResultPayload = {
  mode: GameMode;
  selectedTeam: string;
  selectedEraLabel: string;
  resultModeLabel?: string;
  returnPath?: string;
  simulationResult: SeasonProjection;
  lineup: ResultPlayer[];
  totals: Achievement[];
  originalTotals?: Achievement[];
  adjustedTotals?: Achievement[];
  showAdjustedStats?: boolean;
};

export type GameMode = "classic" | "all-time" | "per-100" | "best-season";
export type RosterSortMode = string;
type RosterSortDirection = "desc" | "asc";
export type RosterSortScores = Record<
  RosterSortMode,
  (player: Player, selection: DraftSelection, statsEngineConfig: StatsEngineConfig) => number
>;
export type RosterSortOption = {
  id: RosterSortMode;
  label: string;
};
export type LeagueAverage = Record<string, number | string | null | undefined>;
export type LeagueAverages = Record<string, LeagueAverage>;
export type StatsEngineConfig = {
  allTimeTsBaseline: number;
  leagueAverages: LeagueAverages;
  tsBlendWeights: {
    absolute: number;
    era: number;
  };
};
export type LineupEntry = {
  position: Position;
  player: Player;
  selection: DraftSelection;
};
export type GameCourtConfig = {
  mode: GameMode;
  logoLabel: string;
  scoreLabel: string;
  resultStorageKey: string;
  resultsPath: string;
  returnPath?: string;
  resultModeLabel?: string;
  howTo?: {
    content: HowToOverlayContent;
    storageKey: string;
  };
  seasonTiers: SeasonTier[];
  usesStatsEngineConfig?: boolean;
  supportsAdjustedStats?: boolean;
  showAdjustedStatsControl?: boolean;
  showRosterSortControls?: boolean;
  useRosterScoreTiebreaker?: boolean;
  badgeScoreWeights?: Record<string, number>;
  rosterSortOptions?: readonly RosterSortOption[];
  defaultRosterSortMode?: RosterSortMode;
  defaultRosterSortDirection?: RosterSortDirection;
  courtAchievementLimit: number;
  formatPlayerName?: (
    player: Player,
    selection: DraftSelection,
    statsEngineConfig: StatsEngineConfig,
  ) => string;
  resolveDraftSelection?: (
    player: Player,
    selection: DraftSelection,
    statsEngineConfig: StatsEngineConfig,
  ) => DraftSelection;
  rosterSummaryText?: (team: string, eraLabel: string) => string;
  buildAchievementTotals: (
    slots: LineupSlot[],
    statsEngineConfig: StatsEngineConfig,
    showAdjustedStats: boolean,
  ) => Achievement[];
  buildPlayerAchievements: (
    player: Player,
    selection: DraftSelection,
    statsEngineConfig: StatsEngineConfig,
    showAdjustedStats: boolean,
  ) => Achievement[];
  buildResultAchievements?: (
    player: Player,
    selection: DraftSelection,
    statsEngineConfig: StatsEngineConfig,
    showAdjustedStats: boolean,
  ) => Achievement[];
  buildRosterFeedAchievements: (
    player: Player,
    selection: DraftSelection,
    statsEngineConfig: StatsEngineConfig,
    showAdjustedStats: boolean,
    rosterSortMode?: RosterSortMode,
  ) => Achievement[];
  rosterSortScores: RosterSortScores;
  eraOptionsForTeam: (players: Player[], team: string) => string[];
  lineupSlotScore: (
    slot: LineupSlot | undefined,
    assignedPosition: Position,
    statsEngineConfig: StatsEngineConfig,
  ) => number;
  playerScore: (player: Player, selection: DraftSelection, statsEngineConfig: StatsEngineConfig) => number;
  playerHasRecordedTeamEra: (player: Player, team: string, canonicalEra: string) => boolean;
  positionBonusForSlot: (
    slot: LineupSlot | undefined,
    assignedPosition: Position,
    statsEngineConfig: StatsEngineConfig,
  ) => PositionBonus | undefined;
};

const FALLBACK_ALL_TIME_TS_BASELINE = 0.54;
const DEFAULT_STATS_ENGINE_CONFIG: StatsEngineConfig = {
  allTimeTsBaseline: FALLBACK_ALL_TIME_TS_BASELINE,
  leagueAverages: {},
  tsBlendWeights: {
    absolute: 0.5,
    era: 0.5,
  },
};
const DEFAULT_ROSTER_SORT_OPTIONS = [
  { id: "mixed", label: "Mixed" },
  { id: "stats", label: "Stats" },
  { id: "awards", label: "Awards" },
] as const satisfies readonly RosterSortOption[];
const ROSTER_SORT_CONTROL_CLASS =
  "h-10 rounded-lg border border-white/12 bg-[#242938] px-3 text-sm font-black normal-case tracking-normal text-white outline-none transition focus:border-[#31d6a1] focus:ring-2 focus:ring-[#31d6a1]/20";
const ADMIN_DEFAULT_TEAM = "LAL";
const ADMIN_DEFAULT_ERA = "10's";
const ADMIN_ERA_OPTIONS = ["60's", "70's", "80's", "90's", "00's", "10's", "20's"] as const;
const PUBLIC_TEAM_PLACEHOLDER = "?";
const PUBLIC_ERA_PLACEHOLDER = "?";
const PUBLIC_ROUND_COUNT = 5;
const POSITIONS: Position[] = ["PG", "SG", "SF", "PF", "C"];
const POSITION_FILTER_OPTIONS = ["All", "G", "F", "C"] as const;
type PositionFilter = (typeof POSITION_FILTER_OPTIONS)[number];
const CURRENT_NBA_TEAMS = [
  "ABA",
  "ATL",
  "BKN",
  "BOS",
  "CHA",
  "CHI",
  "CLE",
  "DAL",
  "DEN",
  "DET",
  "GSW",
  "HOU",
  "IND",
  "LAC",
  "LAL",
  "MEM",
  "MIA",
  "MIL",
  "MIN",
  "NOP",
  "NYK",
  "OKC",
  "ORL",
  "PHI",
  "PHX",
  "POR",
  "SAC",
  "SAS",
  "TOR",
  "UTA",
  "WAS",
]; // The '40s and '50s eras are now combined into the '60s era for display and filtering purposes.
const TEAM_FIRST_ERAS: Record<string, string> = { // Updated to reflect the combined '40s, '50s, and '60s era.
  ABA: "60's",
  ATL: "60's",
  BKN: "60's",
  BOS: "60's",
  CHA: "80's",
  CHI: "60's",
  CLE: "70's",
  DAL: "80's",
  DEN: "60's",
  DET: "60's",
  GSW: "60's",
  HOU: "60's",
  IND: "60's",
  LAC: "70's",
  LAL: "60's",
  MEM: "90's",
  MIA: "80's",
  MIL: "60's",
  MIN: "80's",
  NOP: "00's",
  NYK: "60's",
  OKC: "60's",
  ORL: "80's",
  PHI: "60's",
  PHX: "60's",
  POR: "70's",
  SAC: "60's",
  SAS: "60's",
  TOR: "90's",
  UTA: "70's",
  WAS: "60's",
};
const DEFAULT_ERAS = ["60's", "90's", "00's", "10's", "20's"]; // Added '60s as a default era option.
const SPIN_DURATION_MS = 1320;
const SPIN_TICK_MS = 72;
type SpinTileStyle = CSSProperties & {
  "--spin-primary": string;
  "--spin-accent": string;
  "--spin-kicker": string;
  "--spin-number": string;
};
type SpinTarget = "all" | "team" | "era";
type PublicSpinRoundBehavior = "advance" | "start-first-round" | "free-reroll";
const UNKNOWN_SPIN_TILE_STYLE: SpinTileStyle = {
  "--spin-primary": "#202637",
  "--spin-accent": "#aeb4c2",
  "--spin-kicker": "#cfd3df",
  "--spin-number": "#f4f2ec",
};
const ERA_TILE_STYLES: Record<string, SpinTileStyle> = { // '40s and '50s now use the '60s style.
  // "40's": {
  //   "--spin-primary": "#574536",
  //   "--spin-accent": "#c89b5f",
  //   "--spin-kicker": "#ffdba8",
  //   "--spin-number": "#fff7e6",
  // },
  // "50's": {
  //   "--spin-primary": "#24504a",
  //   "--spin-accent": "#7ad7c8",
  //   "--spin-kicker": "#aaf5ea",
  //   "--spin-number": "#f0fffc",
  // },
  "60's": {
    "--spin-primary": "#254772",
    "--spin-accent": "#ffcf56",
    "--spin-kicker": "#ffe6a1",
    "--spin-number": "#ffffff",
  },
  "70's": {
    "--spin-primary": "#6d371d",
    "--spin-accent": "#ff8f35",
    "--spin-kicker": "#ffc08a",
    "--spin-number": "#fff3df",
  },
  "80's": {
    "--spin-primary": "#25246d",
    "--spin-accent": "#ff4fc4",
    "--spin-kicker": "#ffb4e8",
    "--spin-number": "#ffffff",
  },
  "90's": {
    "--spin-primary": "#1d1d22",
    "--spin-accent": "#e23d3d",
    "--spin-kicker": "#ff9292",
    "--spin-number": "#ffffff",
  },
  "00's": {
    "--spin-primary": "#183b72",
    "--spin-accent": "#c7d1df",
    "--spin-kicker": "#e9f1fb",
    "--spin-number": "#ffffff",
  },
  "10's": {
    "--spin-primary": "#123f46",
    "--spin-accent": "#31d6a1",
    "--spin-kicker": "#89f0cd",
    "--spin-number": "#ffffff",
  },
  "20's": {
    "--spin-primary": "#321a66",
    "--spin-accent": "#7de0ff",
    "--spin-kicker": "#b6f0ff",
    "--spin-number": "#ffffff",
  },
};
export function countValue(count: number) {
  return `${count}x`;
}

export function numericAccoladeValue(value: unknown) {
  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }

  const numeric = Number(value ?? 0);

  return Number.isFinite(numeric) ? numeric : 0;
}

function positiveNumberValue(value: unknown, fallback: number) {
  const numeric = Number(value);

  return Number.isFinite(numeric) && numeric > 0 ? numeric : fallback;
}

export function getCanonicalEra(era: string) {
  if (era === "40's" || era === "50's") {
    return "60's";
  }
  return era;
}

function normalizeName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function eraSortValue(era: string) {
  const canonicalEra = getCanonicalEra(era); // Use canonical era for sorting
  const decade = Number(canonicalEra.slice(0, 2));

  if (Number.isNaN(decade)) {
    return 9999;
  }

  return decade >= 60 ? 1900 + decade : 2000 + decade; // Adjusted for '60s as earliest canonical
}

export function fullEraLabel(era: string) {
  const canonicalEra = getCanonicalEra(era); // Use canonical era for labeling
  const decade = Number(canonicalEra.slice(0, 2));

  if (Number.isNaN(decade)) {
    return canonicalEra;
  }
  return `${decade >= 40 ? 1900 + decade : 2000 + decade}s`;
}

function normalizeAdminEraInput(value: string) {
  const compactValue = value.trim().toLowerCase().replace(/[^0-9a-z]/g, "");

  if (/^\d{4}s?$/.test(compactValue)) {
    return `${compactValue.slice(2, 4)}'s`;
  }

  if (/^\d{2}s?$/.test(compactValue)) {
    return `${compactValue.slice(0, 2)}'s`;
  }

  return value.trim().replace(/[’`]/g, "'");
}

function resolveAdminEraInput(value: string) {
  const normalizedValue = normalizeAdminEraInput(value).toLowerCase();

  return ADMIN_ERA_OPTIONS.find((era) => era.toLowerCase() === normalizedValue) ?? null;
}

function buildDraftSelection(team: string, era: string): DraftSelection {
  return {
    team,
    era,
    eraLabel: fullEraLabel(era),
  };
}

export function teamEraExists(team: string, era: string) {
  const firstEra = TEAM_FIRST_ERAS[team];

  return !firstEra || eraSortValue(getCanonicalEra(era)) >= eraSortValue(firstEra);
}

function playerMatchesPositionFilter(player: Player, filter: PositionFilter) {
  if (filter === "All") {
    return true;
  }

  if (filter === "G") {
    return player.positions.some((position) => position === "PG" || position === "SG");
  }

  if (filter === "F") {
    return player.positions.some((position) => position === "SF" || position === "PF");
  }

  return player.positions.includes("C");
}

function currentPositionForPlayer(lineup: Lineup, playerId: string) {
  return POSITIONS.find((position) => lineup[position]?.player.id === playerId) ?? null;
}

function placementStatus(lineup: Lineup, player: Player, target: Position): PlacementStatus {
  if (!player.positions.includes(target)) {
    return "blocked";
  }

  const source = currentPositionForPlayer(lineup, player.id);
  const targetPlayer = lineup[target]?.player;

  if (source === target) {
    return "same";
  }

  if (!targetPlayer) {
    return "move";
  }

  if (!source) {
    return "move";
  }

  if (source && targetPlayer.positions.includes(source)) {
    return "swap";
  }

  return "blocked";
}

function playerInitials(name: string) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  if (initials.length >= 2) {
    return initials.slice(0, 2);
  }

  const fallback = name.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();

  return fallback.slice(0, 2).padEnd(2, fallback[0] ?? "?");
}

function randomInteger(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomItem<T>(items: T[]) {
  return items[Math.floor(Math.random() * items.length)];
}

function randomDifferentItem<T>(items: T[], current: T) {
  const options = items.length > 1 ? items.filter((item) => item !== current) : items;

  return randomItem(options);
}

type EraOptionsResolver = (players: Player[], team: string) => string[];

function randomDraftSelection(
  players: Player[],
  teamOptions: string[],
  resolveEraOptionsForTeam: EraOptionsResolver,
  currentTeam?: string,
  currentEra?: string,
) {
  const teamsWithEraData = teamOptions.filter((team) => resolveEraOptionsForTeam(players, team).length > 0);
  const validTeamOptions = teamsWithEraData.length ? teamsWithEraData : teamOptions;
  const team = currentTeam ? randomDifferentItem(validTeamOptions, currentTeam) : randomItem(validTeamOptions);
  const eras = resolveEraOptionsForTeam(players, team);
  const fallbackEras = DEFAULT_ERAS.filter((era) => teamEraExists(team, era));
  const eraOptions = eras.length ? eras : fallbackEras.length ? fallbackEras : DEFAULT_ERAS;
  const era = currentEra ? randomDifferentItem(eraOptions, currentEra) : randomItem(eraOptions);

  return buildDraftSelection(team, era);
}

function teamOptionsForEra(
  players: Player[],
  teamOptions: string[],
  era: string,
  resolveEraOptionsForTeam: EraOptionsResolver,
) {
  const canonicalEra = getCanonicalEra(era);
  const validTeams = teamOptions.filter((team) => {
    const eras = resolveEraOptionsForTeam(players, team);

    return eras.includes(canonicalEra);
  });

  return validTeams;
}

function randomTeamSelectionForEra(
  players: Player[],
  teamOptions: string[],
  era: string,
  currentTeam: string,
  resolveEraOptionsForTeam: EraOptionsResolver,
) {
  const validTeams = teamOptionsForEra(players, teamOptions, era, resolveEraOptionsForTeam);

  if (!validTeams.length) {
    return randomDraftSelection(players, teamOptions, resolveEraOptionsForTeam, currentTeam, era);
  }

  const team = randomDifferentItem(validTeams, currentTeam);

  return buildDraftSelection(team, era);
}

function randomEraSelectionForTeam(
  players: Player[],
  team: string,
  currentEra: string,
  resolveEraOptionsForTeam: EraOptionsResolver,
) {
  const eras = resolveEraOptionsForTeam(players, team);
  const validEras = eras.length ? eras : DEFAULT_ERAS.filter((era) => teamEraExists(team, era));
  const era = randomDifferentItem(validEras.length ? validEras : DEFAULT_ERAS, currentEra);

  return buildDraftSelection(team, era);
}

function teamSpinTileStyle(team: string): SpinTileStyle {
  if (team === PUBLIC_TEAM_PLACEHOLDER) {
    return UNKNOWN_SPIN_TILE_STYLE;
  }

  const theme = teamThemeStyle(team);

  return {
    "--spin-primary": theme["--team-primary"],
    "--spin-accent": theme["--team-secondary"],
    "--spin-kicker": theme["--team-readable-secondary"],
    "--spin-number": theme["--team-readable-number"],
  };
}

function eraSpinTileStyle(era: string): SpinTileStyle {
  if (era === PUBLIC_ERA_PLACEHOLDER) {
    return UNKNOWN_SPIN_TILE_STYLE;
  }

  return ERA_TILE_STYLES[getCanonicalEra(era)] ?? ERA_TILE_STYLES["20's"]; // Use canonical era for style
}

function formatLegacyScore(score: number) {
  return Number.isInteger(score) ? String(score) : score.toFixed(1);
}

function playerIsStephCurry(player: Player) {
  return normalizeName(player.name) === "stephen curry";
}

function projectSeasonRecord(score: number, hasStephCurry: boolean, seasonTiers: SeasonTier[]): SeasonProjection {
  const tier = seasonTiers.find((candidate) => score >= candidate.minScore) ?? seasonTiers[seasonTiers.length - 1];
  const wins = tier.minWins === tier.maxWins ? tier.minWins : randomInteger(tier.minWins, tier.maxWins);
  const losses = Math.max(0, tier.fixedLosses ?? 82 - wins);
  const isHistoricStephRun = tier.tier === "S- (Historic Season)" && hasStephCurry;
  const description =
    isHistoricStephRun || (wins === 73 && losses === 9)
      ? "What a historic season, beat the bulls record, you got the unanimous MVP, you are now up 3-1 in the finals, what could go wrong?"
      : tier.description;

  return {
    score,
    wins,
    losses,
    tier: tier.tier,
    description,
  };
}

export default function GameCourt({ config }: { config: GameCourtConfig }) {
  const {
    mode,
    logoLabel,
    scoreLabel,
    resultStorageKey,
    resultsPath,
    returnPath,
    resultModeLabel = logoLabel,
    howTo,
    seasonTiers,
    usesStatsEngineConfig = false,
    supportsAdjustedStats = false,
    showRosterSortControls = true,
    useRosterScoreTiebreaker = true,
    badgeScoreWeights = {},
    rosterSortOptions = DEFAULT_ROSTER_SORT_OPTIONS,
    defaultRosterSortMode,
    defaultRosterSortDirection = "desc",
    courtAchievementLimit,
    formatPlayerName,
    resolveDraftSelection,
    rosterSummaryText,
    buildAchievementTotals,
    buildPlayerAchievements,
    buildResultAchievements,
    buildRosterFeedAchievements,
    rosterSortScores,
    eraOptionsForTeam: resolveEraOptionsForTeam,
    lineupSlotScore,
    playerScore,
    playerHasRecordedTeamEra,
    positionBonusForSlot,
  } = config;
  const initialRosterSortMode =
    defaultRosterSortMode ?? rosterSortOptions[0]?.id ?? DEFAULT_ROSTER_SORT_OPTIONS[0].id;
  const router = useRouter();
  const courtRef = useRef<HTMLDivElement | null>(null);
  const spinIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const spinTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultNavigationTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const calculatingResultsRef = useRef(false);
  const openingAutoSpinStartedAtRef = useRef<number | null>(null);
  const gameHeaderActionRef = useRef<(action: GameHeaderAction, value?: string) => void>(() => { });
  const [players, setPlayers] = useState<Player[]>(() => getCachedPlayers<Player>() ?? []);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [authPanelOpen, setAuthPanelOpen] = useState(false);
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginPending, setLoginPending] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState(PUBLIC_TEAM_PLACEHOLDER);
  const [selectedEra, setSelectedEra] = useState(PUBLIC_ERA_PLACEHOLDER);
  const [positionFilter, setPositionFilter] = useState<PositionFilter>("All");
  const [rosterSortMode, setRosterSortMode] = useState<RosterSortMode>(initialRosterSortMode);
  const [rosterSortDirection, setRosterSortDirection] =
    useState<RosterSortDirection>(defaultRosterSortDirection);
  const [statsEngineConfig, setStatsEngineConfig] = useState<StatsEngineConfig>(DEFAULT_STATS_ENGINE_CONFIG);
  const accoladeWeightsVersion = useAccoladeWeightsVersion();
  const [rosterSearch, setRosterSearch] = useState("");
  const [lineup, setLineup] = useState<Lineup>({});
  const [selectedSlot, setSelectedSlot] = useState<Position | null>(null);
  const [mobileMoveSource, setMobileMoveSource] = useState<Position | null>(null);
  const [positionPickerPlayer, setPositionPickerPlayer] = useState<Player | null>(null);
  const [draggedPlayerId, setDraggedPlayerId] = useState<string | null>(null);
  const [draggedFromPosition, setDraggedFromPosition] = useState<Position | null>(null);
  const [publicRoundsSpent, setPublicRoundsSpent] = useState(0);
  const [awaitingPublicPick, setAwaitingPublicPick] = useState(false);
  const [publicTeamSwapUsed, setPublicTeamSwapUsed] = useState(false);
  const [publicEraSwapUsed, setPublicEraSwapUsed] = useState(false);
  const [openingAutoSpinActive, setOpeningAutoSpinActive] = useState(false);
  const [openingAutoSpinComplete, setOpeningAutoSpinComplete] = useState(false);
  const [openingRerollAvailable, setOpeningRerollAvailable] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const lightMode = useSyncExternalStore(subscribeToColorMode, colorModeSnapshot, () => false);
  const toggleLightMode = useCallback(() => setStoredLightMode(!lightMode), [lightMode]);
  const adjustedStatsEnabled = useSyncExternalStore(subscribeToAdjustedStats, adjustedStatsSnapshot, () => false);
  const showAdjustedStats = supportsAdjustedStats && adjustedStatsEnabled;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [, setStatus] = useState("Ready");
  const [loading, setLoading] = useState(() => !getCachedPlayers<Player>());
  const [calculatingResults, setCalculatingResults] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTipIndex, setActiveTipIndex] = useState(FIRST_GAME_TIP_INDEX);
  const activeTip = GAME_TIPS[activeTipIndex] ?? GAME_TIPS[0];
  const [spinningTarget, setSpinningTarget] = useState<SpinTarget | null>(null);
  const isSpinning = spinningTarget !== null;
  const spinStatusLabel =
    openingAutoSpinActive
      ? "WARMING ROSTERS..."
      : spinningTarget === "team"
        ? "TEAM SPINNING..."
        : spinningTarget === "era"
          ? "ERA SPINNING..."
          : "SPINNING...";

  const resetRosterFeedControls = useCallback(() => {
    setPositionFilter("All");
    setRosterSearch("");
    setRosterSortMode(initialRosterSortMode);
    setRosterSortDirection(defaultRosterSortDirection);
  }, [defaultRosterSortDirection, initialRosterSortMode]);

  useEffect(() => {
    let active = true;

    async function loadPlayers() {
      try {
        const cachedPlayers = getCachedPlayers<Player>();

        if (cachedPlayers) {
          setPlayers(cachedPlayers);
          setError(null);
          setLoading(false);
          return;
        }

        if (active) {
          setLoading(true);
        }

        const data = await loadCachedPlayers<Player>();
        if (active) {
          setPlayers(data);
          setError(null);
        }
      } catch (fetchError) {
        if (active) {
          setError(fetchError instanceof Error ? fetchError.message : "Unable to fetch players");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadPlayers();
    void syncAccoladeWeightsFromApi();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!usesStatsEngineConfig) {
      return;
    }

    let active = true;

    async function loadStatsEngineConfig() {
      try {
        const config = await loadApiJson<Partial<StatsEngineConfig>>("/api/stats-engine-config");
        const tsBlendWeights = config.tsBlendWeights ?? DEFAULT_STATS_ENGINE_CONFIG.tsBlendWeights;

        if (!active) {
          return;
        }

        setStatsEngineConfig({
          allTimeTsBaseline: positiveNumberValue(
            config.allTimeTsBaseline,
            DEFAULT_STATS_ENGINE_CONFIG.allTimeTsBaseline,
          ),
          leagueAverages:
            config.leagueAverages && typeof config.leagueAverages === "object" ? config.leagueAverages : {},
          tsBlendWeights: {
            absolute: positiveNumberValue(
              tsBlendWeights.absolute,
              DEFAULT_STATS_ENGINE_CONFIG.tsBlendWeights.absolute,
            ),
            era: positiveNumberValue(tsBlendWeights.era, DEFAULT_STATS_ENGINE_CONFIG.tsBlendWeights.era),
          },
        });
      } catch {
        // Fall back to the baked-in values if the API is unavailable.
      }
    }

    loadStatsEngineConfig();

    return () => {
      active = false;
    };
  }, [usesStatsEngineConfig]);

  useEffect(() => {
    let active = true;

    async function checkAdminSession() {
      try {
        const response = await fetch("/api/admin/session", { cache: "no-store" });
        const data = (await response.json()) as { admin?: boolean };

        if (!active) {
          return;
        }

        setIsAdmin(Boolean(data.admin));

        if (data.admin) {
          setSelectedTeam((currentTeam) =>
            currentTeam === PUBLIC_TEAM_PLACEHOLDER ? ADMIN_DEFAULT_TEAM : currentTeam,
          );
          setSelectedEra((currentEra) =>
            currentEra === PUBLIC_ERA_PLACEHOLDER ? ADMIN_DEFAULT_ERA : currentEra,
          );
        }
      } catch {
        if (active) {
          setIsAdmin(false);
        }
      } finally {
        if (active) {
          setAuthChecked(true);
        }
      }
    }

    function handleAdminSessionChange() {
      void checkAdminSession();
    }

    checkAdminSession();
    window.addEventListener(ADMIN_SESSION_CHANGE_EVENT, handleAdminSessionChange);

    return () => {
      active = false;
      window.removeEventListener(ADMIN_SESSION_CHANGE_EVENT, handleAdminSessionChange);
    };
  }, []);

  useEffect(
    () => () => {
      if (spinIntervalRef.current) {
        clearInterval(spinIntervalRef.current);
      }

      if (spinTimeoutRef.current) {
        clearTimeout(spinTimeoutRef.current);
      }

      if (resultNavigationTimeoutRef.current) {
        clearTimeout(resultNavigationTimeoutRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    const tipInterval = window.setInterval(() => {
      setActiveTipIndex((currentIndex) => nextRotatingGameTipIndex(currentIndex));
    }, 10000);

    return () => {
      window.clearInterval(tipInterval);
    };
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 760px)");
    const syncViewport = () => setIsMobileViewport(mediaQuery.matches);

    syncViewport();
    mediaQuery.addEventListener("change", syncViewport);

    return () => mediaQuery.removeEventListener("change", syncViewport);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    }

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

  useEffect(
    () => subscribeToGameHeaderAction((action, value) => gameHeaderActionRef.current(action, value)),
    [],
  );

  useEffect(() => () => setGameHeaderState(null), []);

  const teamOptions = CURRENT_NBA_TEAMS;
  const hasSelectedTeam = selectedTeam !== PUBLIC_TEAM_PLACEHOLDER;
  const hasSelectedEra = selectedEra !== PUBLIC_ERA_PLACEHOLDER;

  const eraOptions = useMemo(
    () => (hasSelectedTeam ? resolveEraOptionsForTeam(players, selectedTeam) : []),
    [hasSelectedTeam, players, resolveEraOptionsForTeam, selectedTeam],
  );
  const activeEra = hasSelectedEra
    ? isAdmin
      ? selectedEra
      : eraOptions.includes(selectedEra)
        ? selectedEra
        : eraOptions[eraOptions.length - 1] ?? selectedEra
    : PUBLIC_ERA_PLACEHOLDER;
  const hasActiveDraftSelection = hasSelectedTeam && activeEra !== PUBLIC_ERA_PLACEHOLDER;
  const publicGameComplete = publicRoundsSpent >= PUBLIC_ROUND_COUNT && !awaitingPublicPick;
  const publicSpinAllowed =
    authChecked &&
    !loading &&
    !error &&
    !isAdmin &&
    !isSpinning &&
    openingAutoSpinComplete &&
    !awaitingPublicPick &&
    publicRoundsSpent < PUBLIC_ROUND_COUNT;
  const publicTeamSwapAllowed =
    authChecked &&
    !loading &&
    !error &&
    !isAdmin &&
    hasActiveDraftSelection &&
    awaitingPublicPick &&
    !publicTeamSwapUsed &&
    !isSpinning;
  const publicEraSwapAllowed =
    authChecked &&
    !loading &&
    !error &&
    !isAdmin &&
    hasActiveDraftSelection &&
    awaitingPublicPick &&
    !publicEraSwapUsed &&
    !isSpinning;
  const rosterSelectionDisabled =
    !isAdmin && (!authChecked || !hasActiveDraftSelection || !awaitingPublicPick || isSpinning || publicGameComplete);
  const publicDisplayRound = Math.min(
    publicRoundsSpent + (!awaitingPublicPick && publicRoundsSpent < PUBLIC_ROUND_COUNT ? 1 : 0),
    PUBLIC_ROUND_COUNT,
  );
  const showPublicRosterSpinCta = publicSpinAllowed;
  const showOpeningRerollCta =
    authChecked &&
    !loading &&
    !error &&
    !isAdmin &&
    !isSpinning &&
    openingRerollAvailable &&
    awaitingPublicPick &&
    hasActiveDraftSelection &&
    publicRoundsSpent === 1;
  const rosterSpinCtaVisible = showOpeningRerollCta || showPublicRosterSpinCta;
  const gameHeaderTitle = isAdmin ? "Admin Workspace" : `Round ${publicDisplayRound}/${PUBLIC_ROUND_COUNT}`;
  const gameHeaderEyebrow = isAdmin ? "Admin Mode" : resultModeLabel;

  useEffect(() => {
    setGameHeaderState({
      adminSelection: isAdmin
        ? {
          era: activeEra,
          eraOptions: ADMIN_ERA_OPTIONS,
          team: selectedTeam,
          teamOptions,
        }
        : undefined,
      eyebrow: gameHeaderEyebrow,
      resetDisabled: !authChecked || isSpinning || calculatingResults,
      resetLabel: isAdmin ? "Clear lineup" : "Reset draft",
      showAdjustedStatsToggle: supportsAdjustedStats,
      showReset: true,
      title: gameHeaderTitle,
    });
  }, [
    authChecked,
    activeEra,
    calculatingResults,
    gameHeaderEyebrow,
    gameHeaderTitle,
    isAdmin,
    isSpinning,
    mode,
    selectedTeam,
    supportsAdjustedStats,
    teamOptions,
  ]);

  const selectedPlayerIds = useMemo(
    () =>
      new Set(
        Object.values(lineup).flatMap((slot) => (slot ? [slot.player.id] : [])),
      ),
    [lineup],
  );
  const selectedPlayerCount = selectedPlayerIds.size;
  const normalizedRosterSearch = useMemo(() => normalizeName(rosterSearch), [rosterSearch]);

  const filteredPlayers = useMemo(
    () => {
      const selection = buildDraftSelection(selectedTeam, activeEra);
      const fallbackSortMode = rosterSortOptions[0]?.id ?? DEFAULT_ROSTER_SORT_OPTIONS[0].id;
      const sortScore =
        rosterSortScores[rosterSortMode] ??
        rosterSortScores[fallbackSortMode] ??
        rosterSortScores.mixed ??
        playerScore;
      const scoreCache = new Map<string, { legacy: number; priority: number }>();
      const scoresForPlayer = (player: Player) => {
        const cached = scoreCache.get(player.id);

        if (cached) {
          return cached;
        }

        const scores = {
          legacy: playerScore(player, selection, statsEngineConfig),
          priority: sortScore(player, selection, statsEngineConfig),
        };

        scoreCache.set(player.id, scores);
        return scores;
      };

      return (hasActiveDraftSelection ? players : [])
        .filter((player) => {
          void accoladeWeightsVersion;
          const canonicalSelectedEra = getCanonicalEra(activeEra);

          if (!teamEraExists(selectedTeam, canonicalSelectedEra)) {
            return false;
          }

          return playerHasRecordedTeamEra(player, selectedTeam, canonicalSelectedEra);
        })
        .filter((player) => !selectedPlayerIds.has(player.id))
        .filter((player) => playerMatchesPositionFilter(player, positionFilter))
        .filter((player) => {
          if (!normalizedRosterSearch) {
            return true;
          }

          const displayName = formatPlayerName ? formatPlayerName(player, selection, statsEngineConfig) : player.name;

          return normalizeName(`${displayName} ${player.name} ${playerInitials(player.name)} ${player.positions.join(" ")}`).includes(
            normalizedRosterSearch,
          );
        })
        .sort((a, b) => {
          const aScores = scoresForPlayer(a);
          const bScores = scoresForPlayer(b);
          const rawPriorityDelta = bScores.priority - aScores.priority;
          const effectiveRosterSortDirection = isMobileViewport ? "desc" : rosterSortDirection;
          const priorityDelta = effectiveRosterSortDirection === "desc" ? rawPriorityDelta : -rawPriorityDelta;

          if (priorityDelta) {
            return priorityDelta;
          }

          if (useRosterScoreTiebreaker) {
            const legacyDelta = bScores.legacy - aScores.legacy;

            if (legacyDelta) {
              return legacyDelta;
            }
          }

          return a.name.localeCompare(b.name);
        });
    },
    [
      activeEra,
      formatPlayerName,
      hasActiveDraftSelection,
      isMobileViewport,
      normalizedRosterSearch,
      playerHasRecordedTeamEra,
      playerScore,
      players,
      positionFilter,
      rosterSortDirection,
      rosterSortMode,
      rosterSortOptions,
      rosterSortScores,
      selectedPlayerIds,
      selectedTeam,
      statsEngineConfig,
      accoladeWeightsVersion,
      useRosterScoreTiebreaker,
    ],
  );

  const draggedPlayer = useMemo(
    () => players.find((player) => player.id === draggedPlayerId) ?? null,
    [draggedPlayerId, players],
  );

  const dropStatuses = useMemo(
    () =>
      Object.fromEntries(
        POSITIONS.map((position) => {
          if (!draggedPlayer || (isSpinning && !isAdmin)) return [position, "blocked"];
          const status = placementStatus(lineup, draggedPlayer, position);

          if (isAdmin) return [position, status];

          // Public mode: 
          // 1. Swapping/Moving on the court (draggedFromPosition is not null) is allowed.
          // 2. Roster to court (draggedFromPosition is null) is allowed only if target slot is empty.
          if (draggedFromPosition !== null) {
            return [position, status === "move" || status === "swap" || status === "same" ? status : "blocked"];
          }
          return [position, (status === "move" && !lineup[position]) || status === "same" ? status : "blocked"];
        }),
      ) as Record<Position, PlacementStatus>,
    [draggedPlayer, isAdmin, lineup, draggedFromPosition, isSpinning],
  );

  const lineupComplete = POSITIONS.every((position) => Boolean(lineup[position]));
  const lineupEntries = useMemo(
    () =>
      POSITIONS.flatMap((position) => {
        const slot = lineup[position];

        return slot ? [{ position, player: slot.player, selection: slot.selection }] : [];
      }),
    [lineup],
  );
  const lineupSlots = useMemo(
    () => lineupEntries.map(({ player, selection }) => ({ player, selection })),
    [lineupEntries],
  );
  const originalLineupAchievementTotals = useMemo(
    () => {
      void accoladeWeightsVersion;
      return buildAchievementTotals(lineupSlots, statsEngineConfig, false);
    },
    [accoladeWeightsVersion, buildAchievementTotals, lineupSlots, statsEngineConfig],
  );
  const adjustedLineupAchievementTotals = useMemo(
    () => {
      void accoladeWeightsVersion;
      return supportsAdjustedStats
        ? buildAchievementTotals(lineupSlots, statsEngineConfig, true)
        : originalLineupAchievementTotals;
    },
    [accoladeWeightsVersion, buildAchievementTotals, lineupSlots, originalLineupAchievementTotals, statsEngineConfig, supportsAdjustedStats],
  );
  const lineupAchievementTotals =
    supportsAdjustedStats && showAdjustedStats ? adjustedLineupAchievementTotals : originalLineupAchievementTotals;
  const teamLegacyScore = Number(
    POSITIONS.reduce(
      (sum, position) => sum + lineupSlotScore(lineup[position], position, statsEngineConfig),
      0,
    ).toFixed(2),
  );
  const lineupHasStephCurry = POSITIONS.some((position) => {
    const player = lineup[position]?.player;

    return player ? playerIsStephCurry(player) : false;
  });
  const teamTileSpinning = spinningTarget === "all" || spinningTarget === "team";
  const eraTileSpinning = spinningTarget === "all" || spinningTarget === "era";

  const simulateSeason = useCallback(() => {
    if (calculatingResultsRef.current) {
      return;
    }

    if (!lineupComplete) {
      setStatus("Fill all five court slots before simulating.");
      return;
    }

    calculatingResultsRef.current = true;
    setCalculatingResults(true);
    setStatus("Calculating results...");

    if (resultNavigationTimeoutRef.current) {
      clearTimeout(resultNavigationTimeoutRef.current);
    }

    resultNavigationTimeoutRef.current = setTimeout(() => {
      try {
        const result = projectSeasonRecord(teamLegacyScore, lineupHasStephCurry, seasonTiers);
        const payload: GameResultPayload = {
          mode,
          selectedTeam,
          selectedEraLabel: fullEraLabel(activeEra),
          resultModeLabel,
          returnPath,
          simulationResult: result,
          lineup: lineupEntries.map(({ position, player, selection }) => {
            const resultAchievements = (adjusted: boolean) =>
              buildResultAchievements
                ? buildResultAchievements(player, selection, statsEngineConfig, adjusted)
                : buildPlayerAchievements(player, selection, statsEngineConfig, adjusted);
            const originalAchievements = resultAchievements(false);
            const adjustedAchievements = supportsAdjustedStats ? resultAchievements(true) : originalAchievements;

            return {
              position,
              player: {
                id: player.id,
                name: player.name,
                displayName: formatPlayerName ? formatPlayerName(player, selection, statsEngineConfig) : undefined,
              },
              selection: resolveDraftSelection ? resolveDraftSelection(player, selection, statsEngineConfig) : selection,
              scoreContribution: lineupSlotScore(lineup[position], position, statsEngineConfig),
              achievements:
                supportsAdjustedStats && showAdjustedStats ? adjustedAchievements : originalAchievements,
              originalAchievements: supportsAdjustedStats ? originalAchievements : undefined,
              adjustedAchievements: supportsAdjustedStats ? adjustedAchievements : undefined,
              positionBonus: positionBonusForSlot(lineup[position], position, statsEngineConfig),
            };
          }),
          totals: lineupAchievementTotals,
          originalTotals: supportsAdjustedStats ? originalLineupAchievementTotals : undefined,
          adjustedTotals: supportsAdjustedStats ? adjustedLineupAchievementTotals : undefined,
          showAdjustedStats: supportsAdjustedStats ? showAdjustedStats : undefined,
        };

        sessionStorage.setItem(resultStorageKey, JSON.stringify(payload));
        setStatus(`${result.tier}: ${result.wins}-${result.losses}`);
        router.push(resultsPath);
      } catch {
        calculatingResultsRef.current = false;
        setCalculatingResults(false);
        setStatus("Unable to calculate results. Try again.");
      }
    }, 0);
  }, [
    activeEra,
    adjustedLineupAchievementTotals,
    buildPlayerAchievements,
    buildResultAchievements,
    formatPlayerName,
    lineup,
    lineupAchievementTotals,
    lineupComplete,
    lineupEntries,
    lineupHasStephCurry,
    lineupSlotScore,
    mode,
    originalLineupAchievementTotals,
    positionBonusForSlot,
    resolveDraftSelection,
    resultModeLabel,
    resultStorageKey,
    resultsPath,
    returnPath,
    router,
    selectedTeam,
    seasonTiers,
    showAdjustedStats,
    statsEngineConfig,
    supportsAdjustedStats,
    teamLegacyScore,
  ]);

  const hasAutoSimulated = useRef(false);

  useEffect(() => {
    if (calculatingResults) {
      return;
    }

    if (lineupComplete && !isAdmin && !isSpinning) {
      if (!hasAutoSimulated.current) {
        hasAutoSimulated.current = true;
        simulateSeason();
      }
    } else {
      hasAutoSimulated.current = false;
    }
  }, [calculatingResults, lineupComplete, isAdmin, isSpinning, simulateSeason]);

  function enterAdminMode() {
    setIsAdmin(true);
    setAuthPanelOpen(false);
    setLoginError(null);
    setLoginPassword("");
    setSelectedTeam((currentTeam) => (currentTeam === PUBLIC_TEAM_PLACEHOLDER ? ADMIN_DEFAULT_TEAM : currentTeam));
    setSelectedEra((currentEra) => (currentEra === PUBLIC_ERA_PLACEHOLDER ? ADMIN_DEFAULT_ERA : currentEra));
    setMobileMoveSource(null);
    setPositionPickerPlayer(null);
    setAwaitingPublicPick(false);
    setPublicRoundsSpent(0);
    setPublicTeamSwapUsed(false);
    setPublicEraSwapUsed(false);
    setOpeningAutoSpinActive(false);
    setOpeningAutoSpinComplete(true);
    setOpeningRerollAvailable(false);
  }

  function resetPublicGame() {
    setSelectedTeam(PUBLIC_TEAM_PLACEHOLDER);
    setSelectedEra(PUBLIC_ERA_PLACEHOLDER);
    setLineup({});
    setSelectedSlot(null);
    setMobileMoveSource(null);
    setPositionPickerPlayer(null);
    setDraggedPlayerId(null);
    setDraggedFromPosition(null);
    setPublicRoundsSpent(0);
    setAwaitingPublicPick(false);
    setPublicTeamSwapUsed(false);
    setPublicEraSwapUsed(false);
    setOpeningAutoSpinActive(false);
    setOpeningAutoSpinComplete(false);
    setOpeningRerollAvailable(false);
    setActiveTipIndex(FIRST_GAME_TIP_INDEX);
  }

  async function handleAdminLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginPending(true);
    setLoginError(null);

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: loginUsername,
          password: loginPassword,
        }),
      });
      const data = (await response.json()) as { admin?: boolean; message?: string };

      if (!response.ok || !data.admin) {
        setLoginError(data.message ?? "Unable to sign in.");
        return;
      }

      enterAdminMode();
      dispatchAdminSessionChanged();
    } catch {
      setLoginError("Unable to sign in right now.");
    } finally {
      setLoginPending(false);
    }
  }

  async function handleAdminLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setIsAdmin(false);
    setAuthPanelOpen(false);
    resetPublicGame();
    setStatus("Returned to public mode.");
    dispatchAdminSessionChanged();
  }

  function openHowToFromMenu() {
    if (!howTo) {
      setMobileMenuOpen(false);
      return;
    }

    requestHowToOpen(howTo.storageKey);
    setMobileMenuOpen(false);
  }

  function handleMobileProfileClick() {
    setMobileMenuOpen(false);
    setLoginError(null);

    if (isAdmin) {
      void handleAdminLogout();
      return;
    }

    setAuthPanelOpen((open) => !open);
  }

  function handleCourtSlotSelect(position: Position) {
    setMobileMoveSource(null);

    if (positionPickerPlayer && !isMobileViewport) {
      const assignablePositions = rosterAssignablePositions(positionPickerPlayer);

      if (!assignablePositions.includes(position)) {
        const slot = lineup[position];
        const playsPosition = positionPickerPlayer.positions.includes(position);
        const detail = slot
          ? `${position} is already filled.`
          : playsPosition
            ? `${position} is not available right now.`
            : `${positionPickerPlayer.name} does not play ${position}.`;

        setStatus(detail);
        return;
      }

      choosePositionForPicker(position);
      return;
    }

    setPositionPickerPlayer(null);

    if (!isAdmin && lineup[position]) {
      setStatus("Public lineup slots lock once filled.");
      return;
    }

    setSelectedSlot((current) => (current === position ? null : position));
  }

  function handleMobileLineupSlotSelect(position: Position) {
    setPositionPickerPlayer(null);

    if (mobileMoveSource) {
      if (mobileMoveSource === position) {
        setMobileMoveSource(null);
        return;
      }

      const sourceSlot = lineup[mobileMoveSource];

      if (!sourceSlot) {
        setMobileMoveSource(null);
        handleCourtSlotSelect(position);
        return;
      }

      if (!assignPlayer(sourceSlot.player, position, true)) {
        setMobileMoveSource(null);
      }

      return;
    }

    const slot = lineup[position];

    if (slot) {
      setSelectedSlot(null);
      setMobileMoveSource(position);
      setStatus(`Choose a new position for ${slot.player.name}.`);
      return;
    }

    handleCourtSlotSelect(position);
  }

  function rosterPlayerSelectable(player: Player) {
    if (isAdmin) {
      return true;
    }

    if (rosterSelectionDisabled) {
      return false;
    }

    if (selectedSlot) {
      return !lineup[selectedSlot] && player.positions.includes(selectedSlot);
    }

    return player.positions.some((position) => !lineup[position]);
  }

  function rosterAssignablePositions(player: Player) {
    if (isSpinning) {
      return [];
    }

    if (!isAdmin && rosterSelectionDisabled) {
      return [];
    }

    if (selectedSlot) {
      const status = placementStatus(lineup, player, selectedSlot);

      return !lineup[selectedSlot] && player.positions.includes(selectedSlot) && status !== "blocked"
        ? [selectedSlot]
        : [];
    }

    return POSITIONS.filter((position) => {
      if (!player.positions.includes(position)) {
        return false;
      }

      const status = placementStatus(lineup, player, position);

      if (status === "same") {
        return true;
      }

      return status === "move" && !lineup[position];
    });
  }

  function handleRosterPlayerClick(player: Player) {
    if (!rosterPlayerSelectable(player)) {
      return;
    }

    const assignablePositions = rosterAssignablePositions(player);

    if (!assignablePositions.length) {
      return;
    }

    setPositionPickerPlayer(player);
    setMobileMoveSource(null);
    setDraggedPlayerId(null);
    setDraggedFromPosition(null);
    setStatus(`Select a position for ${player.name}. True-position picks score higher.`);
  }

  function choosePositionForPicker(position: Position) {
    if (!positionPickerPlayer) {
      return;
    }

    if (assignPlayer(positionPickerPlayer, position)) {
      setPositionPickerPlayer(null);
    }
  }

  function assignPlayer(player: Player, preferredPosition?: Position, allowReplace = false) {
    if (isSpinning) {
      setStatus("Wait for the spin to finish before assigning a player.");
      return false;
    }

    const source = currentPositionForPlayer(lineup, player.id);

    if (!isAdmin) {
      // Swapping within the court is always allowed in public mode.
      // Picking from the roster (source is null) is only allowed when awaiting a pick.
      if (!source) { // Player is from roster
        if (rosterSelectionDisabled) {
          setStatus(publicGameComplete ? "Draft complete." : "Spin before choosing the next player.");
          return false;
        }
        if (preferredPosition) {
          const status = placementStatus(lineup, player, preferredPosition);

          if (status === "blocked" || lineup[preferredPosition]) {
            setStatus("Public slots are locked once filled. Use admin mode to replace players.");
            return false;
          }
        }
        allowReplace = false;
      }
    }

    const target =
      preferredPosition ??
      [player.primary_position, ...player.positions.filter((p) => p !== player.primary_position)]
        .find((position) => {
          const status = placementStatus(lineup, player, position);
          return (status === "move" && (allowReplace || !lineup[position])) || status === "same";
        });

    if (!target) {
      setStatus(`${player.name} has no open eligible slot.`);
      setSelectedSlot(null);
      return false;
    }

    if (!player.positions.includes(target)) {
      setStatus(`${player.name} is ${player.positions.join("/")} and cannot be slotted at ${target}.`);
      setSelectedSlot(null);
      return false;
    }

    const status = placementStatus(lineup, player, target);
    const targetSlot = lineup[target];
    const targetPlayer = targetSlot?.player;

    if (status === "same") {
      setSelectedSlot(null);
      setStatus(`${player.name} is already assigned to ${target}.`);
      return false;
    }

    if (status === "blocked" || (!allowReplace && targetPlayer && !source)) {
      const detail =
        targetPlayer && source
          ? `${targetPlayer.name} cannot move to ${source}.`
          : `${target} is already occupied.`;

      setStatus(`${player.name} was not moved. ${detail}`);
      setSelectedSlot(null);
      return false;
    }

    const replacedPlayer = allowReplace ? targetPlayer : null;

    setLineup((currentLineup) => {
      const next = { ...currentLineup };
      const currentSource = currentPositionForPlayer(currentLineup, player.id);
      const existingSlot = currentSource ? currentLineup[currentSource] : null;
      const baseSelection = buildDraftSelection(selectedTeam, activeEra);
      const selection =
        existingSlot?.selection ??
        (resolveDraftSelection ? resolveDraftSelection(player, baseSelection, statsEngineConfig) : baseSelection);
      const targetSlot = next[target];

      if (currentSource) {
        delete next[currentSource];
      }

      next[target] = { player, selection };

      if (status === "swap" && currentSource && targetSlot) {
        next[currentSource] = targetSlot;
      }

      return next;
    });
    setSelectedSlot(null);
    setMobileMoveSource(null);
    setPositionPickerPlayer(null);
    setStatus(
      status === "swap" && source && targetPlayer
        ? `${player.name} swapped to ${target}; ${targetPlayer.name} moved to ${source}.`
        : replacedPlayer
          ? `${player.name} replaced ${replacedPlayer.name} at ${target}.`
          : `${player.name} assigned to ${target}.`,
    );
    if (!isAdmin && !source) {
      setAwaitingPublicPick(false);
      setOpeningRerollAvailable(false);
    }
    return true;
  }

  function handleDragStart(event: DragEvent<HTMLButtonElement>, player: Player, sourcePosition: Position | null = null) {
    if (isSpinning && !isAdmin) {
      setStatus("Wait for the spin to finish before moving players.");
    }

    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/x-player-id", player.id);
    event.dataTransfer.setData("application/x-source-position", sourcePosition ?? "");
    event.dataTransfer.setData("text/plain", player.name);
    setDraggedPlayerId(player.id);
    setDraggedFromPosition(sourcePosition);
    setSelectedSlot(null);
    setMobileMoveSource(null);
    setPositionPickerPlayer(null);
  }

  function dragEndedInsideCourt(event: DragEvent<HTMLButtonElement>) {
    const courtBounds = courtRef.current?.getBoundingClientRect();

    if (!courtBounds) {
      return false;
    }

    return (
      event.clientX >= courtBounds.left &&
      event.clientX <= courtBounds.right &&
      event.clientY >= courtBounds.top &&
      event.clientY <= courtBounds.bottom
    );
  }

  function handleDragEnd(event: DragEvent<HTMLButtonElement>) {
    // In public mode, dragging a player off the court should not remove them.
    // The drag operation itself is allowed to start, but the drop effect will be 'none'
    // if not dropped on a valid target. We only allow removal in admin mode.
    if (!isAdmin && draggedFromPosition !== null) { // If dragging from court in public mode
      setDraggedPlayerId(null); // Reset dragged state without removing the player
      setDraggedFromPosition(null);
      return;
    }

    if (draggedFromPosition && event.dataTransfer.dropEffect === "none" && !dragEndedInsideCourt(event)) {
      const removedPlayer = lineup[draggedFromPosition]?.player;

      setLineup((currentLineup) => {
        const next = { ...currentLineup };
        delete next[draggedFromPosition];
        return next;
      });
      setSelectedSlot(null);
      setStatus(removedPlayer ? `${removedPlayer.name} removed from ${draggedFromPosition}.` : "Player removed from lineup.");
    }

    setDraggedPlayerId(null);
    setDraggedFromPosition(null);
  }

  function handleSlotDragOver(event: DragEvent<HTMLButtonElement>, position: Position) {
    if (!draggedPlayer || dropStatuses[position] === "blocked") {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }

  function handleSlotDrop(event: DragEvent<HTMLButtonElement>, position: Position) {
    event.preventDefault();

    if (!draggedPlayer) return;

    assignPlayer(draggedPlayer, position, true);
    setDraggedPlayerId(null);
    setDraggedFromPosition(null);
  }

  function rosterDropAllowed(targetPlayer: Player) {
    return Boolean(isAdmin && draggedPlayer && draggedFromPosition && targetPlayer.positions.includes(draggedFromPosition));
  }

  function handleRosterDragOver(event: DragEvent<HTMLButtonElement>, targetPlayer: Player) {
    if (!rosterDropAllowed(targetPlayer)) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }

  function handleRosterDrop(event: DragEvent<HTMLButtonElement>, targetPlayer: Player) {
    event.preventDefault();

    // In public mode, dropping onto the roster is never allowed.
    if (!isAdmin) return;

    if (!draggedPlayer || !draggedFromPosition) {
      setDraggedPlayerId(null);
      setDraggedFromPosition(null);
      return;
    }

    if (!targetPlayer.positions.includes(draggedFromPosition)) {
      setStatus(`${targetPlayer.name} cannot be slotted at ${draggedFromPosition}.`);
      setDraggedPlayerId(null);
      setDraggedFromPosition(null);
      return;
    }

    const baseSelection = buildDraftSelection(selectedTeam, activeEra);
    const resolvedSelection = resolveDraftSelection
      ? resolveDraftSelection(targetPlayer, baseSelection, statsEngineConfig)
      : baseSelection;

    setLineup((currentLineup) => ({
      ...currentLineup,
      [draggedFromPosition]: {
        player: targetPlayer,
        selection: resolvedSelection,
      },
    }));
    setSelectedSlot(null);
    setStatus(`${targetPlayer.name} replaced ${draggedPlayer.name} at ${draggedFromPosition}.`);
    setDraggedPlayerId(null);
    setDraggedFromPosition(null);
  }

  useEffect(() => {
    function resetTransientDraftUi() {
      setSelectedSlot(null);
      setMobileMoveSource(null);
      setPositionPickerPlayer(null);
      setDraggedPlayerId(null);
      setDraggedFromPosition(null);
      resetRosterFeedControls();
    }

    gameHeaderActionRef.current = (action, value) => {
      if (action === "set-admin-team" || action === "set-admin-era") {
        if (!authChecked || !isAdmin || isSpinning || calculatingResults || !value) {
          return;
        }

        if (action === "set-admin-team") {
          const team = value.trim().toUpperCase();

          if (!teamOptions.includes(team)) {
            setStatus(`Unknown team code: ${value}.`);
            return;
          }

          resetTransientDraftUi();
          setSelectedTeam(team);
          setStatus(`Roster feed set to ${team} ${fullEraLabel(activeEra)}.`);
          return;
        }

        const era = resolveAdminEraInput(value);

        if (!era) {
          setStatus(`Unknown era: ${value}.`);
          return;
        }

        resetTransientDraftUi();
        setSelectedEra(era);
        setStatus(`Roster feed set to ${selectedTeam} ${fullEraLabel(era)}.`);
        return;
      }

      if (action !== "reset" || !authChecked || isSpinning) {
        return;
      }

      if (isAdmin) {
        setLineup({});
        setSelectedSlot(null);
        setMobileMoveSource(null);
        setPositionPickerPlayer(null);
        setDraggedPlayerId(null);
        setDraggedFromPosition(null);
        setStatus("Lineup cleared.");
        return;
      }

      setSelectedTeam(PUBLIC_TEAM_PLACEHOLDER);
      setSelectedEra(PUBLIC_ERA_PLACEHOLDER);
      setLineup({});
      setSelectedSlot(null);
      setMobileMoveSource(null);
      setPositionPickerPlayer(null);
      setDraggedPlayerId(null);
      setDraggedFromPosition(null);
      setPublicRoundsSpent(0);
      setAwaitingPublicPick(false);
      setPublicTeamSwapUsed(false);
      setPublicEraSwapUsed(false);
      setOpeningAutoSpinActive(false);
      setOpeningAutoSpinComplete(false);
      setOpeningRerollAvailable(false);
      setActiveTipIndex(FIRST_GAME_TIP_INDEX);
      setAuthPanelOpen(false);
      setLoginError(null);
      setStatus("Public draft reset.");
    };
  }, [
    activeEra,
    authChecked,
    calculatingResults,
    isAdmin,
    isSpinning,
    resetRosterFeedControls,
    selectedTeam,
    teamOptions,
  ]);

  function draftSelectionHasPublicEligiblePlayer(selection: DraftSelection) {
    const canonicalEra = getCanonicalEra(selection.era);

    if (!teamEraExists(selection.team, canonicalEra)) {
      return false;
    }

    return players.some(
      (player) =>
        playerHasRecordedTeamEra(player, selection.team, canonicalEra) &&
        !selectedPlayerIds.has(player.id) &&
        player.positions.some((position) => !lineup[position]),
    );
  }

  function selectionForSpinTarget(target: SpinTarget, requirePublicEligiblePlayer = false) {
    const currentTeam = hasSelectedTeam ? selectedTeam : undefined;
    const currentEra = activeEra !== PUBLIC_ERA_PLACEHOLDER ? activeEra : undefined;
    const buildSelection = () => {
      if (target === "team" && currentTeam && currentEra) {
        return randomTeamSelectionForEra(players, teamOptions, activeEra, selectedTeam, resolveEraOptionsForTeam);
      }

      if (target === "era" && currentTeam && currentEra) {
        return randomEraSelectionForTeam(players, selectedTeam, activeEra, resolveEraOptionsForTeam);
      }

      return randomDraftSelection(players, teamOptions, resolveEraOptionsForTeam, currentTeam, currentEra);
    };
    const fallbackSelection = buildSelection();

    if (!requirePublicEligiblePlayer || draftSelectionHasPublicEligiblePlayer(fallbackSelection)) {
      return fallbackSelection;
    }

    for (let attempt = 0; attempt < 40; attempt += 1) {
      const candidateSelection = buildSelection();

      if (draftSelectionHasPublicEligiblePlayer(candidateSelection)) {
        return candidateSelection;
      }
    }

    return fallbackSelection;
  }

  function applySpinSelection(selection: DraftSelection, target: SpinTarget) {
    if (target === "team" || target === "all") {
      setSelectedTeam(selection.team);
    }

    if (target === "era" || target === "all") {
      setSelectedEra(selection.era);
    }
  }

  const selectionForSpinTargetRef = useRef(selectionForSpinTarget);
  const applySpinSelectionRef = useRef(applySpinSelection);

  useEffect(() => {
    selectionForSpinTargetRef.current = selectionForSpinTarget;
    applySpinSelectionRef.current = applySpinSelection;
  });

  function spinTeamEra(
    target: SpinTarget = "all",
    options: { publicRoundBehavior?: PublicSpinRoundBehavior } = {},
  ) {
    if (isSpinning) {
      return;
    }

    setPositionPickerPlayer(null);
    const publicRoundBehavior = options.publicRoundBehavior ?? "advance";
    const isOpeningFreeReroll = publicRoundBehavior === "free-reroll";

    if (!isAdmin) {
      if (target === "all" && !publicSpinAllowed && !isOpeningFreeReroll) {
        setStatus(publicGameComplete ? "All public rounds are complete." : "Choose a player before spinning again.");
        return;
      }

      if (target === "all" && isOpeningFreeReroll && !showOpeningRerollCta) {
        setStatus("The free opening reroll is no longer available.");
        return;
      }

      if (target === "team" && !publicTeamSwapAllowed) {
        setStatus("The public team swap is no longer available.");
        return;
      }

      if (target === "era" && !publicEraSwapAllowed) {
        setStatus("The public era swap is no longer available.");
        return;
      }
    }

    const finalSelection = selectionForSpinTarget(target, !isAdmin);

    if (spinIntervalRef.current) {
      clearInterval(spinIntervalRef.current);
    }

    if (spinTimeoutRef.current) {
      clearTimeout(spinTimeoutRef.current);
    }

    setSelectedSlot(null);
    setMobileMoveSource(null);
    resetRosterFeedControls();
    setDraggedPlayerId(null);
    setDraggedFromPosition(null);
    setSpinningTarget(target);
    setOpeningRerollAvailable(false);
    setStatus("Spinning...");
    setActiveTipIndex(randomRotatingGameTipIndex());

    spinIntervalRef.current = setInterval(() => {
      const previewSelection = selectionForSpinTarget(target);

      applySpinSelection(previewSelection, target);
    }, SPIN_TICK_MS);

    spinTimeoutRef.current = setTimeout(() => {
      if (spinIntervalRef.current) {
        clearInterval(spinIntervalRef.current);
        spinIntervalRef.current = null;
      }

      spinTimeoutRef.current = null;
      applySpinSelection(finalSelection, target);
      setSpinningTarget(null);
      setStatus(`Spun ${finalSelection.team} ${finalSelection.eraLabel}.`);
      setActiveTipIndex(randomRotatingGameTipIndex());

      if (!isAdmin) {
        if (target === "all") {
          if (publicRoundBehavior === "advance") {
            setPublicRoundsSpent((roundsSpent) => Math.min(roundsSpent + 1, PUBLIC_ROUND_COUNT));
          } else if (publicRoundBehavior === "start-first-round") {
            setPublicRoundsSpent((roundsSpent) => Math.max(roundsSpent, 1));
          }

          setAwaitingPublicPick(true);
        } else if (target === "team") {
          setPublicTeamSwapUsed(true);
        } else {
          setPublicEraSwapUsed(true);
        }
      }
    }, SPIN_DURATION_MS);
  }

  useEffect(() => {
    const openingGameStarted = publicRoundsSpent > 0 || awaitingPublicPick || selectedPlayerCount > 0;

    if (openingAutoSpinActive && (isAdmin || error || openingAutoSpinComplete)) {
      const stopOpeningSpin = window.setTimeout(() => {
        if (spinIntervalRef.current) {
          clearInterval(spinIntervalRef.current);
          spinIntervalRef.current = null;
        }

        if (spinTimeoutRef.current) {
          clearTimeout(spinTimeoutRef.current);
          spinTimeoutRef.current = null;
        }

        openingAutoSpinStartedAtRef.current = null;
        setOpeningAutoSpinActive(false);
        setSpinningTarget(null);
      }, 0);

      return () => window.clearTimeout(stopOpeningSpin);
    }

    if (!authChecked || isAdmin || openingAutoSpinComplete || openingGameStarted || error) {
      return;
    }

    if (!openingAutoSpinActive) {
      const startOpeningSpin = window.setTimeout(() => {
        if (spinIntervalRef.current) {
          clearInterval(spinIntervalRef.current);
        }

        if (spinTimeoutRef.current) {
          clearTimeout(spinTimeoutRef.current);
          spinTimeoutRef.current = null;
        }

        setPositionPickerPlayer(null);
        setSelectedSlot(null);
        setMobileMoveSource(null);
        resetRosterFeedControls();
        setDraggedPlayerId(null);
        setDraggedFromPosition(null);
        setOpeningRerollAvailable(false);
        setActiveTipIndex(FIRST_GAME_TIP_INDEX);
        openingAutoSpinStartedAtRef.current = Date.now();
        setOpeningAutoSpinActive(true);
        setSpinningTarget("all");
        setStatus("Spinning while the roster warms...");

        spinIntervalRef.current = setInterval(() => {
          applySpinSelectionRef.current(selectionForSpinTargetRef.current("all"), "all");
        }, SPIN_TICK_MS);
      }, 0);

      return () => window.clearTimeout(startOpeningSpin);
    }

    if (loading || !players.length) {
      return;
    }

    const openingSpinStartedAt = openingAutoSpinStartedAtRef.current ?? Date.now();
    const remainingSpinMs = Math.max(SPIN_DURATION_MS - (Date.now() - openingSpinStartedAt), 0);
    const finishOpeningSpin = window.setTimeout(() => {
      if (spinIntervalRef.current) {
        clearInterval(spinIntervalRef.current);
        spinIntervalRef.current = null;
      }

      if (spinTimeoutRef.current) {
        clearTimeout(spinTimeoutRef.current);
        spinTimeoutRef.current = null;
      }

      const finalSelection = selectionForSpinTargetRef.current("all", true);
      applySpinSelectionRef.current(finalSelection, "all");
      openingAutoSpinStartedAtRef.current = null;
      setPublicRoundsSpent(1);
      setAwaitingPublicPick(true);
      setOpeningAutoSpinActive(false);
      setOpeningAutoSpinComplete(true);
      setOpeningRerollAvailable(true);
      setSpinningTarget(null);
      setActiveTipIndex(randomRotatingGameTipIndex());
      setStatus(`Spun ${finalSelection.team} ${finalSelection.eraLabel}. One free reroll is available.`);
    }, remainingSpinMs);

    return () => window.clearTimeout(finishOpeningSpin);
  }, [
    authChecked,
    awaitingPublicPick,
    error,
    isAdmin,
    loading,
    openingAutoSpinActive,
    openingAutoSpinComplete,
    players.length,
    publicRoundsSpent,
    resetRosterFeedControls,
    selectedPlayerCount,
  ]);

  const positionPickerAssignablePositions = positionPickerPlayer ? rosterAssignablePositions(positionPickerPlayer) : [];
  const desktopPositionPickerPlayer = !isMobileViewport ? positionPickerPlayer : null;
  const desktopPositionPickerTooltip = desktopPositionPickerPlayer
    ? `Select a position for ${formatPlayerName
      ? formatPlayerName(desktopPositionPickerPlayer, buildDraftSelection(selectedTeam, activeEra), statsEngineConfig)
      : desktopPositionPickerPlayer.name
    }. True-position picks score higher.`
    : null;
  const desktopCourtTip = !desktopPositionPickerPlayer && hasActiveDraftSelection && !isSpinning ? activeTip : null;
  const mobileFooterSlots: MobileGameFooterSlot[] = POSITIONS.map((position) => {
    const slot = lineup[position];
    const mobileSourceSlot = mobileMoveSource ? lineup[mobileMoveSource] : undefined;
    const canReceiveMobileMove = Boolean(
      mobileSourceSlot &&
      mobileMoveSource !== position &&
      placementStatus(lineup, mobileSourceSlot.player, position) !== "blocked",
    );
    const selected = selectedSlot === position || mobileMoveSource === position;
    const mobileLineupBadgeAchievements =
      (mode === "classic" || mode === "per-100" || mode === "best-season") && selected && slot
        ? selectCourtBadgeAchievements(
          buildPlayerAchievements(
            slot.player,
            slot.selection,
            statsEngineConfig,
            supportsAdjustedStats && showAdjustedStats,
          ),
          courtAchievementLimit,
          badgeScoreWeights,
        )
        : [];

    return {
      ariaLabel: slot ? `${slot.player.name}, ${position}` : `${position} slot`,
      badges: mobileLineupBadgeAchievements.length ? (
        <CourtAchievementBadges achievements={mobileLineupBadgeAchievements} />
      ) : null,
      canMove: canReceiveMobileMove,
      filled: Boolean(slot),
      key: position,
      label: position,
      onClick: () => handleMobileLineupSlotSelect(position),
      selected,
      style: slot ? teamThemeStyle(slot.selection.team) : undefined,
      token: slot ? playerInitials(slot.player.name) : position,
    };
  });
  const mobileFooterNavItems: MobileGameFooterNavItem[] = [
    { active: true, id: "play", label: "Play" },
    { id: "feed", label: "Feed", onClick: () => setSelectedSlot(null) },
    { id: "leaderboard", label: "Leaderboard" },
    { id: "challenges", label: "Challenges" },
    { id: "profile", label: isAdmin ? "Logout" : "Profile", onClick: handleMobileProfileClick },
  ];
  const renderAuthPanel = (className = "") => (
    <form
      className={`game-auth-panel ${className} grid w-[280px] max-w-[calc(100vw-2rem)] gap-3 rounded-lg border border-white/12 bg-[#202431] p-4 shadow-2xl shadow-black/35`}
      onSubmit={handleAdminLogin}
    >
      <label className="grid gap-1 text-xs font-black uppercase tracking-[0.12em] text-[#cfd3df]">
        Username
        <input
          autoComplete="username"
          className="h-10 rounded-lg border border-white/12 bg-[#242938] px-3 text-sm font-semibold normal-case tracking-normal text-white outline-none transition focus:border-[#31d6a1] focus:ring-2 focus:ring-[#31d6a1]/20"
          value={loginUsername}
          onChange={(event) => setLoginUsername(event.target.value)}
        />
      </label>

      <label className="grid gap-1 text-xs font-black uppercase tracking-[0.12em] text-[#cfd3df]">
        Password
        <input
          autoComplete="current-password"
          className="h-10 rounded-lg border border-white/12 bg-[#242938] px-3 text-sm font-semibold normal-case tracking-normal text-white outline-none transition focus:border-[#31d6a1] focus:ring-2 focus:ring-[#31d6a1]/20"
          type="password"
          value={loginPassword}
          onChange={(event) => setLoginPassword(event.target.value)}
        />
      </label>

      {loginError ? <p className="text-xs font-semibold text-[#ffbf86]">{loginError}</p> : null}

      <button
        className="h-10 rounded-lg border border-[#31d6a1]/45 bg-[#31d6a1] px-4 text-sm font-black text-[#15171f] transition hover:bg-[#65e8bf] disabled:cursor-wait disabled:border-white/10 disabled:bg-white/[0.08] disabled:text-[#8f96a7]"
        disabled={loginPending}
        type="submit"
      >
        {loginPending ? "Signing In..." : "Sign In"}
      </button>
    </form>
  );

  return (
    <main
      aria-busy={calculatingResults}
      className={`game-page game-page-${mode} ${lightMode ? "game-page-light" : "game-page-dark"
        } min-h-screen bg-[#15171f] text-[#f4f2ec]`}
    >
      <section className="game-shell mx-auto grid max-w-7xl gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(420px,520px)_1fr] lg:px-8">
        <aside className="game-roster-panel flex max-h-[720px] min-h-[560px] flex-col overflow-hidden rounded-lg border border-white/10 bg-[#202431] lg:sticky lg:top-5 lg:h-[calc(100vh-132px)] lg:max-h-[calc(100vh-132px)] lg:min-h-0">
          {isSpinning ? (
            <div className="spin-stage game-spin-stage flex min-h-0 flex-1 flex-col px-4 py-5">
              <div className="spin-stage-header">
                <span className="spin-stage-mark" aria-hidden="true" />
                <span className="text-xs font-black uppercase tracking-[0.16em] text-[#31d6a1]">Draft Draw</span>
              </div>

              <div
                className="game-spin-grid mt-5 grid grid-cols-2 gap-3"
                aria-busy={isSpinning}
                aria-live={isSpinning ? "off" : "polite"}
              >
                <SpinTile
                  label="Team"
                  onSpin={() => spinTeamEra("team")}
                  style={teamSpinTileStyle(selectedTeam)}
                  disabled={isSpinning}
                  tone="team"
                  value={selectedTeam}
                  spinning={teamTileSpinning}
                />
                <SpinTile
                  label="Era"
                  onSpin={() => spinTeamEra("era")}
                  style={eraSpinTileStyle(activeEra)}
                  disabled={isSpinning}
                  tone="era"
                  value={activeEra}
                  spinning={eraTileSpinning}
                />
              </div>

              <div className="spin-stage-meter mt-5" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>

              <p className="mt-5 text-center text-base font-black uppercase text-[#cfd3df]">{spinStatusLabel}</p>
              <RosterTipCard tip={activeTip} className="spin-stage-tip mt-5" />
            </div>
          ) : (
            <>
              <div
                className={`roster-feed-header border-b border-white/10 px-4 py-4 ${rosterSpinCtaVisible ? "roster-feed-header-spin-cta" : ""
                  }`}
              >
                <div>
                  <p className="roster-feed-title text-xs font-bold uppercase tracking-[0.16em] text-[#31d6a1]">
                    Roster Feed
                  </p>
                  <div
                    className="roster-draw-desktop roster-draw-grid game-spin-grid mt-2 grid grid-cols-2 gap-3"
                    aria-live="polite"
                  >
                    <SpinTile
                      label="Team"
                      onSpin={() => spinTeamEra("team")}
                      style={teamSpinTileStyle(selectedTeam)}
                      disabled={isAdmin ? isSpinning : !publicTeamSwapAllowed}
                      tone="team"
                      value={selectedTeam}
                      spinning={teamTileSpinning}
                    />
                    <SpinTile
                      label="Era"
                      onSpin={() => spinTeamEra("era")}
                      style={eraSpinTileStyle(activeEra)}
                      disabled={isAdmin ? isSpinning : !publicEraSwapAllowed}
                      tone="era"
                      value={activeEra}
                      spinning={eraTileSpinning}
                    />
                  </div>
                  <div className="mobile-draw-row" aria-live="polite">
                    <div className="mobile-draw-chips" aria-label="Current team and era">
                      <span className="mobile-draw-chip mobile-draw-chip-team" style={teamSpinTileStyle(selectedTeam)}>
                        {selectedTeam}
                      </span>
                      <span className="mobile-draw-chip mobile-draw-chip-era" style={eraSpinTileStyle(activeEra)}>
                        {activeEra}
                      </span>
                    </div>
                    <div className="mobile-draw-actions" aria-label="Spin team or era">
                      <button
                        className="mobile-draw-spin mobile-draw-spin-team"
                        disabled={isAdmin ? isSpinning : !publicTeamSwapAllowed}
                        type="button"
                        onClick={() => spinTeamEra("team")}
                      >
                        <IconRefresh />
                        <span>Team</span>
                      </button>
                      <button
                        className="mobile-draw-spin mobile-draw-spin-era"
                        disabled={isAdmin ? isSpinning : !publicEraSwapAllowed}
                        type="button"
                        onClick={() => spinTeamEra("era")}
                      >
                        <IconRefresh />
                        <span>Era</span>
                      </button>
                    </div>
                  </div>
                </div>

                <p className="roster-selection-summary mt-3 text-xs font-semibold text-[#aeb4c2]">
                  {hasActiveDraftSelection
                    ? rosterSummaryText
                      ? rosterSummaryText(selectedTeam, fullEraLabel(activeEra))
                      : `Showing players with an actual ${selectedTeam} season during the ${fullEraLabel(activeEra)}.`
                    : "No roster drawn yet."}
                </p>

                <div
                  className={`roster-filter-row mt-4 flex flex-wrap items-center gap-2 ${rosterSpinCtaVisible ? "roster-filter-row-mobile-hidden" : ""
                    }`}
                >
                  <div
                    aria-label="Position filter"
                    className="position-filter-group flex h-10 items-center gap-1 rounded-lg bg-[#1a1f2b] p-1"
                    role="group"
                  >
                    {POSITION_FILTER_OPTIONS.map((filter) => (
                      <button
                        key={filter}
                        aria-pressed={positionFilter === filter}
                        className={`h-8 rounded-md px-3 text-sm font-black transition ${positionFilter === filter
                          ? "bg-[#ff6f13] text-white"
                          : "text-[#cfd3df] hover:bg-white/[0.06] hover:text-white"
                          }`}
                        type="button"
                        onClick={() => setPositionFilter(filter)}
                      >
                        {filter}
                      </button>
                    ))}
                  </div>

                  <input
                    aria-label="Search roster"
                    className="h-10 min-w-[112px] flex-[0.85_1_132px] rounded-lg border border-white/12 bg-[#242938] px-3 text-sm font-semibold normal-case tracking-normal text-white outline-none transition placeholder:text-[#aeb4c2] focus:border-[#31d6a1] focus:ring-2 focus:ring-[#31d6a1]/20"
                    placeholder="Search..."
                    type="search"
                    value={rosterSearch}
                    onChange={(event) => setRosterSearch(event.target.value)}
                  />

                  {showRosterSortControls ? (
                    <span className="roster-sort-control flex min-w-[150px] items-center gap-2">
                      <select
                        aria-label="Roster sort filter"
                        className={`${ROSTER_SORT_CONTROL_CLASS} min-w-0 flex-1`}
                        value={rosterSortMode}
                        onChange={(event) => setRosterSortMode(event.target.value)}
                      >
                        {rosterSortOptions.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <button
                        aria-label={
                          rosterSortDirection === "desc"
                            ? "Sort direction descending"
                            : "Sort direction ascending"
                        }
                        className="roster-sort-direction-button h-10 w-10 rounded-lg border border-white/12 bg-[#242938] text-lg font-black leading-none tracking-normal text-white outline-none transition hover:border-[#31d6a1]/50 hover:bg-white/[0.07] focus:border-[#31d6a1] focus:ring-2 focus:ring-[#31d6a1]/20"
                        title={rosterSortDirection === "desc" ? "Descending" : "Ascending"}
                        type="button"
                        onClick={() =>
                          setRosterSortDirection((current) => (current === "desc" ? "asc" : "desc"))
                        }
                      >
                        {rosterSortDirection === "desc" ? "↓" : "↑"}
                      </button>
                    </span>
                  ) : null}
                </div>

                <p className="roster-count mt-3 text-sm font-semibold text-[#cfd3df]">
                  {loading ? "Loading players..." : `${filteredPlayers.length} players available`}
                </p>

                {isAdmin ? (
                  <div className="next-draw-card mt-3 flex flex-col gap-3 rounded-lg border border-[#31d6a1]/45 bg-[#31d6a1]/[0.14] p-3 sm:flex-row sm:items-center sm:justify-between">
                    <span className="grid gap-1">
                      <span className="text-[0.62rem] font-black uppercase tracking-[0.14em] text-[#89f0cd]">
                        Admin Draw
                      </span>
                      <span className="text-lg font-black leading-none text-white">Spin team and era</span>
                    </span>
                    <button
                      aria-label="Spin admin team and era"
                      className="big-spin-button h-12 rounded-lg border border-[#31d6a1]/45 bg-[#31d6a1] px-5 text-sm font-black text-[#15171f] transition hover:bg-[#65e8bf]"
                      type="button"
                      onClick={() => spinTeamEra("all")}
                    >
                      Spin
                    </button>
                  </div>
                ) : showOpeningRerollCta ? (
                  <div className="next-draw-card opening-reroll-card mt-3 flex flex-col gap-3 rounded-lg border border-[#ff8a2a]/45 bg-[#ff8a2a]/[0.13] p-3 sm:flex-row sm:items-center sm:justify-between">
                    <span className="grid gap-1">
                      <span className="text-[0.62rem] font-black uppercase tracking-[0.14em] text-[#ffbf86]">
                        Free Reroll
                      </span>
                      <span className="text-lg font-black leading-none text-white">One opening spin</span>
                    </span>
                    <button
                      aria-label="Use free opening reroll"
                      className="big-spin-button h-12 rounded-lg border border-[#ff8a2a]/50 bg-[#ff8a2a] px-5 text-sm font-black text-[#15171f] transition hover:bg-[#ffbf86]"
                      type="button"
                      onClick={() => spinTeamEra("all", { publicRoundBehavior: "free-reroll" })}
                    >
                      Free Spin
                    </button>
                  </div>
                ) : showPublicRosterSpinCta ? (
                  <div className="next-draw-card mt-3 flex flex-col gap-3 rounded-lg border border-[#31d6a1]/45 bg-[#31d6a1]/[0.14] p-3 sm:flex-row sm:items-center sm:justify-between">
                    <span className="grid gap-1">
                      <span className="text-[0.62rem] font-black uppercase tracking-[0.14em] text-[#89f0cd]">
                        Next Draw
                      </span>
                      <span className="text-lg font-black leading-none text-white">
                        Round {publicDisplayRound}/{PUBLIC_ROUND_COUNT}
                      </span>
                    </span>
                    <button
                      aria-label={`Spin round ${publicDisplayRound}`}
                      className="big-spin-button h-12 rounded-lg border border-[#31d6a1]/45 bg-[#31d6a1] px-5 text-sm font-black text-[#15171f] transition hover:bg-[#65e8bf]"
                      type="button"
                      onClick={() => spinTeamEra("all")}
                    >
                      Spin
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="roster-list-scroll min-h-0 flex-1 overflow-y-auto px-3 py-3">
                {loading ? (
                  <div className="roster-loading-card" role="status" aria-live="polite">
                    <strong>Loading player accolades...</strong>
                    <span className="roster-tip-content" key={`${activeTip.eyebrow}-${activeTip.text}`}>
                      <span className="roster-tip-kicker">{activeTip.eyebrow}</span>
                      <span className="roster-tip-copy">{activeTip.text}</span>
                    </span>
                  </div>
                ) : error ? (
                  <p className="rounded-lg border border-[#ff8a2a]/30 bg-[#ff8a2a]/10 p-4 text-sm font-semibold text-[#ffd5b4]">
                    {error}
                  </p>
                ) : !hasActiveDraftSelection ? (
                  <RosterTipCard tip={activeTip} />
                ) : filteredPlayers.length === 0 ? (
                  <p className="rounded-lg border border-white/10 bg-white/[0.04] p-4 text-sm font-semibold text-[#cfd3df]">
                    {rosterSearch.trim() ? "No players match that search." : "No players found for this team and era."}
                  </p>
                ) : (
                  <div className="grid gap-2">
                    {filteredPlayers.map((player) => {
                      const canRosterSwap = rosterDropAllowed(player);
                      const canSelectPlayer = rosterPlayerSelectable(player);
                      const baseSelection = buildDraftSelection(selectedTeam, activeEra);
                      const playerSelection = resolveDraftSelection
                        ? resolveDraftSelection(player, baseSelection, statsEngineConfig)
                        : baseSelection;
                      const displayPlayerName = formatPlayerName
                        ? formatPlayerName(player, baseSelection, statsEngineConfig)
                        : player.name;
                      const rosterFeedAchievements = buildRosterFeedAchievements(
                        player,
                        playerSelection,
                        statsEngineConfig,
                        supportsAdjustedStats && showAdjustedStats,
                        rosterSortMode,
                      );
                      const showRosterFeedBadges =
                        (mode === "classic" || mode === "per-100" || mode === "best-season") && rosterSortMode === "mixed";
                      const rosterFeedBadgeAchievements = showRosterFeedBadges
                        ? sortBadgeAchievementsByScore(
                          rosterFeedAchievements.filter((achievement) => COURT_BADGE_META_BY_ID[achievement.id]),
                          badgeScoreWeights,
                        )
                        : [];
                      const rosterFeedStripAchievements = showRosterFeedBadges
                        ? rosterFeedAchievements.filter((achievement) => !COURT_BADGE_META_BY_ID[achievement.id])
                        : rosterFeedAchievements;

                      return (
                        <button
                          key={player.id}
                          aria-grabbed={draggedPlayerId === player.id}
                          className={`roster-player-card roster-mode-${rosterSortMode} player-card grid min-h-[82px] grid-cols-1 gap-3 rounded-lg border px-3 ${
                            showRosterFeedBadges ? "pt-7 pb-3" : "py-3"
                          } text-left transition focus:outline-none focus:ring-2 sm:grid-cols-[minmax(150px,0.85fr)_minmax(0,1.15fr)] sm:items-center ${
                            draggedPlayerId === player.id ? "player-card-dragging" : ""
                          } ${canRosterSwap ? "player-card-roster-drop" : ""} ${
                            canSelectPlayer ? "" : "player-card-disabled"
                          }`}
                          disabled={!canSelectPlayer}
                          draggable={true}
                          type="button"
                          onClick={() => handleRosterPlayerClick(player)}
                          onDoubleClick={() => handleRosterPlayerClick(player)}
                          onDragEnd={handleDragEnd}
                          onDragOver={(event) => handleRosterDragOver(event, player)}
                          onDragStart={(event) => handleDragStart(event, player)}
                          onDrop={(event) => handleRosterDrop(event, player)}
                          style={teamThemeStyle(selectedTeam)}
                        >
                          <span className="player-card-info min-w-0">
                            <span className="player-card-name block truncate text-base font-black leading-tight">
                              {displayPlayerName}
                            </span>
                            <span className="player-card-positions mt-1 block text-xs font-black">
                              {player.positions.join(" / ")}
                            </span>
                            <span className="player-card-team block truncate text-xs font-semibold">
                              {playerSelection.team} - {playerSelection.eraLabel}
                            </span>
                          </span>
                          {rosterFeedBadgeAchievements.length ? (
                            <RosterFeedBadges achievements={rosterFeedBadgeAchievements} />
                          ) : null}
                          <AchievementStrip achievements={rosterFeedStripAchievements} />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>

        <section className="game-court-section flex flex-col gap-4 self-start">
          <div
            ref={courtRef}
            className="game-court court-blueprint relative h-[520px] overflow-hidden rounded-lg border border-white/10 shadow-2xl shadow-black/25 sm:h-[560px]"
          >
            <div className="court-key" />
            <div className="court-rim" />
            <div className="court-arc" />

            {POSITIONS.map((position) => (
              <CourtSlot
                key={position}
                lineup={lineup}
                position={position}
                selected={selectedSlot === position} // This is for visual feedback, not drag logic
                canDragPlayer={true} // Allow drag to start, drop targets will restrict
                canDrop={draggedPlayer ? dropStatuses[position] !== "blocked" : false}
                blocked={Boolean(draggedPlayer && dropStatuses[position] === "blocked")}
                swapTarget={dropStatuses[position] === "swap"}
                placementActive={Boolean(desktopPositionPickerPlayer)}
                placementAssignable={positionPickerAssignablePositions.includes(position)}
                placementPrimary={desktopPositionPickerPlayer?.primary_position === position}
                achievementLimit={courtAchievementLimit}
                badgeScoreWeights={badgeScoreWeights}
                buildPlayerAchievements={buildPlayerAchievements}
                formatPlayerName={formatPlayerName}
                resolveDraftSelection={resolveDraftSelection}
                statsEngineConfig={statsEngineConfig}
                showAdjustedStats={supportsAdjustedStats && showAdjustedStats}
                showAchievements={true}
                onSelect={() => handleCourtSlotSelect(position)}
                onPlayerDragEnd={handleDragEnd}
                onPlayerDragStart={(event, player) => handleDragStart(event, player, position)}
                onDragOver={(event) => handleSlotDragOver(event, position)}
                onDrop={(event) => handleSlotDrop(event, position)}
              />
            ))}
          </div>
          {desktopPositionPickerTooltip ? (
            <div className="court-placement-tooltip" role="status">
              {desktopPositionPickerTooltip}
            </div>
          ) : desktopCourtTip ? (
            <div className="court-placement-tooltip court-tip-tooltip" role="note">
              <span className="court-tip-content" key={`${desktopCourtTip.eyebrow}-${desktopCourtTip.text}`}>
                <span className="court-tip-kicker">{desktopCourtTip.eyebrow}</span>
                <span className="court-tip-copy">{desktopCourtTip.text}</span>
              </span>
            </div>
          ) : null}

          {isAdmin ? (
            <div className="game-score-panel flex flex-col gap-3 rounded-lg border border-[#ff8a2a]/25 bg-[#202431] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#ff8a2a]">{scoreLabel}</p>
                <p className="mt-1 text-3xl font-black text-white">{formatLegacyScore(teamLegacyScore)}</p>
              </div>
              <button
                className="simulate-button h-12 rounded-lg border border-[#31d6a1]/45 bg-[#31d6a1] px-5 text-sm font-black text-[#15171f] transition hover:bg-[#65e8bf] disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/[0.06] disabled:text-[#8f96a7]"
                disabled={!lineupComplete || isSpinning || calculatingResults}
                type="button"
                onClick={simulateSeason}
              >
                {calculatingResults ? "Calculating..." : "Simulate Season"}
              </button>
            </div>
          ) : null}
        </section>
      </section>

      {positionPickerPlayer && isMobileViewport ? (
        <div
          aria-labelledby="position-picker-title"
          aria-modal="true"
          className="position-picker"
          role="dialog"
        >
          <button
            aria-label="Close position picker"
            className="position-picker-backdrop"
            type="button"
            onClick={(event) => {
              if (event.detail > 1) {
                return;
              }

              setPositionPickerPlayer(null);
            }}
          />
          <div className="position-picker-panel">
            <div className="position-picker-heading">
              <h2 id="position-picker-title">{positionPickerPlayer.name} - Choose Position</h2>
              <button
                aria-label="Close position picker"
                className="position-picker-close"
                type="button"
                onClick={() => setPositionPickerPlayer(null)}
              >
                x
              </button>
            </div>

            <div className="position-picker-options">
              {POSITIONS.map((position) => {
                const assignable = positionPickerAssignablePositions.includes(position);
                const naturalPosition = positionPickerPlayer.positions.includes(position);

                return (
                  <button
                    key={position}
                    className={`position-picker-option ${assignable ? "position-picker-option-active" : ""}`}
                    disabled={!assignable}
                    type="button"
                    onClick={() => choosePositionForPicker(position)}
                  >
                    <span className="position-picker-position">{position}</span>
                    <span className="position-picker-status">{assignable ? "Pick" : naturalPosition ? "Filled" : "N/A"}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {mobileMenuOpen ? (
        <div className="mobile-menu-layer" id="mobile-game-menu">
          <button
            aria-label="Close menu"
            className="mobile-menu-backdrop"
            type="button"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside aria-label="Menu" className="mobile-menu-panel">
            <header className="mobile-menu-header">
              <h2>Menu</h2>
              <button
                aria-label="Close menu"
                className="mobile-menu-close"
                type="button"
                onClick={() => setMobileMenuOpen(false)}
              >
                <IconClose />
              </button>
            </header>
            <div className="mobile-menu-list">
              <button className="mobile-menu-item" type="button" onClick={openHowToFromMenu}>
                <IconBook />
                <span>How to Play</span>
              </button>
              <button
                aria-pressed={lightMode}
                className="mobile-menu-item mobile-menu-toggle-item"
                type="button"
                onClick={toggleLightMode}
              >
                <IconSettings />
                <span className="mobile-menu-toggle-copy">
                  <span>Light Mode</span>
                  <small>{lightMode ? "On" : "Off"}</small>
                </span>
                <span className="stats-toggle-switch mobile-menu-toggle-switch" aria-hidden="true">
                  <span className="stats-toggle-knob" />
                </span>
              </button>
              <button className="mobile-menu-item" type="button" onClick={() => setMobileMenuOpen(false)}>
                <IconShield />
                <span>Privacy Policy</span>
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      {authPanelOpen ? renderAuthPanel("game-auth-panel-mobile") : null}

      {calculatingResults ? <CalculatingResultsOverlay tip={activeTip} /> : null}

      <MobileGameFooter navItems={mobileFooterNavItems} slots={mobileFooterSlots} />
    </main>
  );
}

function IconClose() {
  return (
    <svg aria-hidden="true" className="mobile-icon" fill="none" viewBox="0 0 24 24">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function IconRefresh() {
  return (
    <svg aria-hidden="true" className="mobile-icon" fill="none" viewBox="0 0 24 24">
      <path d="M20 6v5h-5" />
      <path d="M4 18v-5h5" />
      <path d="M18.5 10.5A6.8 6.8 0 0 0 6.4 7.2L4 10" />
      <path d="M5.5 13.5a6.8 6.8 0 0 0 12.1 3.3L20 14" />
    </svg>
  );
}

function IconBook() {
  return (
    <svg aria-hidden="true" className="mobile-icon" fill="none" viewBox="0 0 24 24">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" />
      <path d="M4 5.5v16M8 7h8" />
    </svg>
  );
}

function IconSettings() {
  return (
    <svg aria-hidden="true" className="mobile-icon" fill="none" viewBox="0 0 24 24">
      <path d="M4 8h9M17 8h3M4 16h3M11 16h9" />
      <circle cx="15" cy="8" r="2" />
      <circle cx="9" cy="16" r="2" />
    </svg>
  );
}

function IconShield() {
  return (
    <svg aria-hidden="true" className="mobile-icon" fill="none" viewBox="0 0 24 24">
      <path d="M12 3 5 6v5.5c0 4.1 2.7 7.7 7 9.5 4.3-1.8 7-5.4 7-9.5V6z" />
    </svg>
  );
}

function SpinTile({
  disabled,
  label,
  onSpin,
  style,
  tone,
  value,
  spinning,
}: {
  disabled: boolean;
  label: string;
  onSpin: () => void;
  style: SpinTileStyle;
  tone: "team" | "era";
  value: string;
  spinning: boolean;
}) {
  return (
    <div
      className={`spin-tile spin-tile-${tone} text-center ${spinning ? "spin-tile-spinning" : ""}`}
      style={style}
    >
      <button
        aria-label={`Spin ${label.toLowerCase()}`}
        className={`spin-tile-action ${spinning ? "spin-tile-action-spinning" : ""}`}
        disabled={disabled}
        type="button"
        onClick={onSpin}
      >
        <span className="sr-only">Spin {label.toLowerCase()}</span>
      </button>
      <span className="spin-tile-inner" aria-hidden="true">
        <span className="spin-tile-topline">
          <span className="spin-tile-label">{label}</span>
          <span className="spin-tile-wheel">
            <span />
          </span>
        </span>
        <span className="spin-tile-reel">
          <span key={`${label}-${value}`} className="spin-tile-value">
            {value}
          </span>
        </span>
      </span>
    </div>
  );
}

const COURT_BADGE_LIMIT = 3;

function achievementTitle(achievement: Achievement) {
  return achievement.title || ACHIEVEMENT_TITLE_BY_ID[achievement.id] || `${achievement.label}: ${achievement.value}`;
}

function achievementBadgeCount(value: string) {
  const trimmedValue = value.trim();
  const countMatch = /^(\d+(?:\.\d+)?)(?:x)?$/i.exec(trimmedValue);

  if (!countMatch || Number(countMatch[1]) <= 1) {
    return null;
  }

  return `${countMatch[1]}x`;
}

function achievementBadgeCountNumber(value: string) {
  const trimmedValue = value.trim();
  const countMatch = /^(\d+(?:\.\d+)?)(?:x)?$/i.exec(trimmedValue);

  return countMatch ? Number(countMatch[1]) : 1;
}

function achievementBadgeScore(achievement: Achievement, badgeScoreWeights: Record<string, number>) {
  return typeof achievement.scoreValue === "number" && Number.isFinite(achievement.scoreValue)
    ? achievement.scoreValue
    : achievementBadgeCountNumber(achievement.value) * (badgeScoreWeights[achievement.id] ?? 0);
}

function sortBadgeAchievementsByScore(
  achievements: Achievement[],
  badgeScoreWeights: Record<string, number>,
) {
  return [...achievements].sort((first, second) => {
    const scoreDelta =
      achievementBadgeScore(second, badgeScoreWeights) - achievementBadgeScore(first, badgeScoreWeights);

    if (scoreDelta) {
      return scoreDelta;
    }

    const countDelta = achievementBadgeCountNumber(second.value) - achievementBadgeCountNumber(first.value);

    if (countDelta) {
      return countDelta;
    }

    return achievementTitle(first).localeCompare(achievementTitle(second));
  });
}

function isFeaturedCourtBadgeAchievement(achievement: Achievement) {
  return Boolean(COURT_BADGE_META_BY_ID[achievement.id]?.featured);
}

function reserveFeaturedBadgeAchievements(achievements: Achievement[], limit: number) {
  const featuredAchievements = achievements.filter(isFeaturedCourtBadgeAchievement);

  if (featuredAchievements.length === 0 || achievements.length <= limit) {
    return achievements.slice(0, limit);
  }

  const regularLimit = Math.max(limit - featuredAchievements.length, 0);
  const regularAchievements = achievements.filter((achievement) => !isFeaturedCourtBadgeAchievement(achievement));

  return [...regularAchievements.slice(0, regularLimit), ...featuredAchievements].slice(0, limit);
}

function selectCourtBadgeAchievements(
  achievements: Achievement[],
  limit: number,
  badgeScoreWeights: Record<string, number>,
) {
  const sortedBadgeAchievements = sortBadgeAchievementsByScore(
    achievements.filter((achievement) => COURT_BADGE_META_BY_ID[achievement.id]),
    badgeScoreWeights,
  );

  return reserveFeaturedBadgeAchievements(sortedBadgeAchievements, Math.min(limit, COURT_BADGE_LIMIT));
}

function courtBadgeTooltip(achievement: Achievement) {
  return `${achievement.value} ${COURT_BADGE_META_BY_ID[achievement.id]?.description ?? achievement.label}`;
}

function RosterTipCard({ className = "", tip }: { className?: string; tip: GameTip }) {
  return (
    <div className={`roster-tip-card ${className}`.trim()} role="note">
      <span className="roster-tip-content" key={`${tip.eyebrow}-${tip.text}`}>
        <span className="roster-tip-kicker">{tip.eyebrow}</span>
        <span className="roster-tip-copy">{tip.text}</span>
      </span>
    </div>
  );
}

function CalculatingResultsOverlay({ tip }: { tip: GameTip }) {
  return (
    <div className="results-calculating-layer" role="status" aria-live="polite">
      <div className="results-calculating-card">
        <span className="results-calculating-spinner" aria-hidden="true" />
        <span className="results-calculating-kicker">Season Simulation</span>
        <strong>Calculating Results</strong>
        <span className="roster-tip-content" key={`${tip.eyebrow}-${tip.text}`}>
          <span className="roster-tip-kicker">{tip.eyebrow}</span>
          <span className="roster-tip-copy">{tip.text}</span>
        </span>
      </div>
    </div>
  );
}

function AchievementStrip({ achievements }: { achievements: Achievement[] }) {
  if (achievements.length === 0) {
    return <span className="achievement-strip achievement-strip-empty" aria-hidden="true" />;
  }

  return (
    <span // AchievementStrip component
      className="achievement-strip roster-achievement-strip"
      aria-label={achievements.map((item) => `${item.value} ${item.label}`).join(", ")}
    >
      {achievements.map((achievement) => {
        const badge = COURT_BADGE_META_BY_ID[achievement.id];
        const count = achievementBadgeCount(achievement.value);
        const achievementKindClass = badge
          ? "achievement-stat-award"
          : "achievement-stat-metric";

        return (
          <span
            aria-label={`${achievement.value} ${achievement.label}. ${achievementTitle(achievement)}`}
            className={`achievement-stat achievement-stat-${achievement.id} ${achievementKindClass} flex-shrink-0`}
            data-tooltip={achievementTitle(achievement)}
            key={achievement.id}
            title={achievementTitle(achievement)}
          >
            {badge ? (
              <span
                className={`achievement-badge-face court-achievement-badge-${badge.variant}`}
                aria-hidden="true"
              >
                <span className="achievement-badge-symbol">{badge.symbol}</span>
                {count ? <span className="achievement-badge-count">{count}</span> : null}
              </span>
            ) : null}
            <span className="achievement-value">{achievement.value}</span>
            <span className="achievement-label">{achievement.label}</span>
          </span>
        );
      })}
    </span>
  );
}

function RosterFeedBadges({ achievements }: { achievements: Achievement[] }) {
  return (
    <span
      className="roster-feed-badges"
      aria-label={achievements.map((item) => `${item.value} ${item.label}`).join(", ")}
    >
      {achievements.map((achievement) => {
        const badge = COURT_BADGE_META_BY_ID[achievement.id];
        const count = achievementBadgeCount(achievement.value);

        if (!badge) {
          return null;
        }

        return (
          <span
            aria-label={`${achievement.value} ${achievement.label}. ${achievementTitle(achievement)}`}
            className={`court-achievement-badge court-achievement-badge-${badge.variant}`}
            data-tooltip={courtBadgeTooltip(achievement)}
            key={achievement.id}
          >
            <span className="court-achievement-badge-symbol" aria-hidden="true">
              {badge.symbol}
            </span>
            {count ? (
              <span className="court-achievement-badge-count" aria-hidden="true">
                {count}
              </span>
            ) : null}
          </span>
        );
      })}
    </span>
  );
}

function CourtSlot({
  achievementLimit,
  badgeScoreWeights,
  buildPlayerAchievements,
  canDragPlayer,
  formatPlayerName,
  lineup,
  position,
  resolveDraftSelection,
  selected,
  statsEngineConfig,
  showAdjustedStats,
  showAchievements,
  canDrop,
  blocked,
  swapTarget,
  placementActive,
  placementAssignable,
  placementPrimary,
  onSelect,
  onPlayerDragEnd,
  onPlayerDragStart,
  onDragOver,
  onDrop,
}: {
  achievementLimit: number;
  buildPlayerAchievements: (
    player: Player,
    selection: DraftSelection,
    statsEngineConfig: StatsEngineConfig,
    showAdjustedStats: boolean,
  ) => Achievement[];
  badgeScoreWeights: Record<string, number>;
  canDragPlayer: boolean;
  formatPlayerName?: (
    player: Player,
    selection: DraftSelection,
    statsEngineConfig: StatsEngineConfig,
  ) => string;
  lineup: Lineup;
  position: Position;
  resolveDraftSelection?: (
    player: Player,
    selection: DraftSelection,
    statsEngineConfig: StatsEngineConfig,
  ) => DraftSelection;
  selected: boolean;
  statsEngineConfig: StatsEngineConfig;
  showAdjustedStats: boolean;
  showAchievements: boolean;
  canDrop: boolean;
  blocked: boolean;
  swapTarget: boolean;
  placementActive: boolean;
  placementAssignable: boolean;
  placementPrimary: boolean;
  onSelect: () => void;
  onPlayerDragEnd: (event: DragEvent<HTMLButtonElement>) => void;
  onPlayerDragStart: (event: DragEvent<HTMLButtonElement>, player: Player) => void;
  onDragOver: (event: DragEvent<HTMLButtonElement>) => void;
  onDrop: (event: DragEvent<HTMLButtonElement>) => void;
}) {
  const slot = lineup[position];
  const player = slot?.player;
  const resolvedSelection =
    player && slot
      ? resolveDraftSelection
        ? resolveDraftSelection(player, slot.selection, statsEngineConfig)
        : slot.selection
      : undefined;
  const displayName =
    player && resolvedSelection
      ? formatPlayerName
        ? formatPlayerName(player, resolvedSelection, statsEngineConfig)
        : player.name
      : undefined;
  const courtAchievements =
    showAchievements && player && resolvedSelection
      ? buildPlayerAchievements(player, resolvedSelection, statsEngineConfig, showAdjustedStats)
      : [];
  const courtBadgeAchievements = selectCourtBadgeAchievements(
    courtAchievements,
    achievementLimit,
    badgeScoreWeights,
  );
  const courtBadgeSummary = courtBadgeAchievements.length
    ? `, ${courtBadgeAchievements.map((achievement) => `${achievement.value} ${achievementTitle(achievement)}`).join(", ")}`
    : "";
  const placementSummary = placementActive ? (placementAssignable ? ", available position" : ", unavailable position") : "";

  return (
    <button
      className={`court-slot court-slot-${position.toLowerCase()} ${selected ? "court-slot-selected" : ""} ${player ? "court-slot-filled" : ""
        } ${player && !canDragPlayer ? "court-slot-locked" : ""} ${canDrop ? "court-slot-can-drop" : ""} ${swapTarget ? "court-slot-swap-target" : ""} ${blocked ? "court-slot-blocked" : ""
        } ${placementActive ? "court-slot-placement-mode" : ""} ${placementAssignable ? "court-slot-placement-target" : ""
        } ${placementAssignable && placementPrimary ? "court-slot-placement-primary" : ""} ${placementActive && !placementAssignable ? "court-slot-placement-unavailable" : ""
        }`}
      type="button"
      aria-grabbed={player ? undefined : false}
      aria-label={player ? `${displayName ?? player.name}, ${position}${courtBadgeSummary}${placementSummary}` : `${position} slot${placementSummary}`}
      aria-disabled={placementActive && !placementAssignable ? true : undefined}
      data-player-name={displayName ?? player?.name}
      draggable={canDragPlayer && Boolean(player)}
      style={resolvedSelection ? teamThemeStyle(resolvedSelection.team) : undefined}
      onClick={onSelect}
      onDragEnd={onPlayerDragEnd}
      onDragOver={onDragOver}
      onDragStart={player ? (event) => onPlayerDragStart(event, player) : undefined}
      onDrop={onDrop}
    >
      <span className="court-slot-position">{position}</span>
      {player && resolvedSelection ? (
        <>
          <span className="court-slot-name">{playerInitials(player.name)}</span>
          <span className="court-slot-team">
            {resolvedSelection.team} - {resolvedSelection.eraLabel}
          </span>
          {courtBadgeAchievements.length ? <CourtAchievementBadges achievements={courtBadgeAchievements} /> : null}
        </>
      ) : null}
    </button>
  );
}

function CourtAchievementBadges({ achievements }: { achievements: Achievement[] }) {
  return (
    <span
      className="court-achievement-badges"
      aria-label={achievements.map((item) => `${item.value} ${item.label}`).join(", ")}
    >
      {achievements.map((achievement) => {
        const badge = COURT_BADGE_META_BY_ID[achievement.id];
        const count = achievementBadgeCount(achievement.value);

        return (
          <span
            aria-label={`${achievement.value} ${achievement.label}. ${achievementTitle(achievement)}`}
            className={`court-achievement-badge court-achievement-badge-${badge.variant}`}
            data-tooltip={courtBadgeTooltip(achievement)}
            key={achievement.id}
          >
            <span className="court-achievement-badge-symbol" aria-hidden="true">
              {badge.symbol}
            </span>
            {count ? (
              <span className="court-achievement-badge-count" aria-hidden="true">
                {count}
              </span>
            ) : null}
          </span>
        );
      })}
    </span>
  );
}
