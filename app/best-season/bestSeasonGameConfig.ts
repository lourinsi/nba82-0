"use client";

import { getAccoladeWeightsVersion } from "../accoladeWeights";
import {
  getCanonicalEra,
  type Accolades,
  type AwardRow,
  type CareerSeason,
  type DraftSelection,
  type GameCourtConfig,
  type LineupSlot,
  type Player,
  type Position,
  type PositionBonus,
  type RosterSortMode,
  type StatsEngineConfig,
  type TeamEra,
} from "../GameCourt";
import {
  CLASSIC_BADGE_SCORE_WEIGHTS_BY_ID,
  CLASSIC_SEASON_TIERS,
} from "../classic/classicGameConfig";
import { BEST_SEASON_HOW_TO, HOW_TO_STORAGE_KEYS } from "../howToContent";
import {
  PER100_ROSTER_SORT_OPTIONS,
  buildAccoladeAchievementsForPlayer,
  buildPer100LineupAchievementTotals,
  buildPer100MetricAchievements,
  buildPer100ResultMetricAchievements,
  classicBlocksForSelection,
  fallbackPer100StatAchievementsForSeasons,
  per100AccoladeScore,
  per100EraOptionsForTeam,
  per100PlayerHasRecordedTeamEra,
  per100PositionScoreMultiplier,
  rawPraForSeasons,
  sortPer100AchievementsByScoreValue,
  type RawPraLine,
} from "../per-100/per100GameConfig";
import {
  careerSeasonsForPer100Selection,
  leagueAverageForPer100Season,
  scorePer100Season,
  seasonEndYear,
  type WeightedPer100SeasonScore,
} from "../per-100/per100Scoring";

export const BEST_SEASON_RESULT_STORAGE_KEY = "nba82_best_season_result";

const OFFICIAL_MVP_START_END_YEAR = 1956;
const OFFICIAL_FINALS_MVP_START_END_YEAR = 1969;
const OFFICIAL_DPOY_START_END_YEAR = 1983;

export type BestSeasonEntry = {
  accolades: Accolades;
  awardsScore: number;
  missingScore: WeightedPer100SeasonScore | null;
  mixedScore: number;
  season: CareerSeason;
  seasonLabel: string;
  seasonScore: WeightedPer100SeasonScore | null;
  statsScore: number;
  yearLabel: string;
};

const bestSeasonEntryCache = new WeakMap<StatsEngineConfig, Map<string, BestSeasonEntry | null>>();

function createEmptySeasonAccolades(season: CareerSeason): Accolades {
  const gamesStarted = Number(season.games_started ?? 0);

  return {
    mvp_count: 0,
    estimated_mvp_count: 0,
    mvp_shares: 0,
    estimated_mvp_shares: 0,
    finals_mvp_count: 0,
    estimated_finals_mvp_count: 0,
    dpoy_count: 0,
    estimated_dpoy_count: 0,
    dpoy_shares: 0,
    estimated_dpoy_shares: 0,
    roy_won: false,
    championship_rings: 0,
    most_improved: 0,
    "6moy": 0,
    olympic_gold_medals: 0,
    olympic_silver_medals: 0,
    olympic_bronze_medals: 0,
    top_3_mvp: 0,
    top_10_mvp: 0,
    top_3_dpoy: 0,
    all_nba_1st: 0,
    all_nba_2nd: 0,
    all_nba_3rd: 0,
    all_def_1st: 0,
    all_def_2nd: 0,
    all_rookie_1st: 0,
    all_rookie_2nd: 0,
    all_star_selections: 0,
    all_star_mvp_count: 0,
    seasons_played: 1,
    scoring_titles: 0,
    assist_titles: 0,
    rebound_titles: 0,
    three_point_titles: 0,
    steal_titles: 0,
    block_titles: 0,
    three_point_contest_wins: 0,
    games_started: Number.isFinite(gamesStarted) && gamesStarted > 0 ? Math.floor(gamesStarted) : 0,
    aba_mvp_count: 0,
    aba_mvp_shares: 0,
    aba_playoffs_mvp_count: 0,
    aba_all_league_1st: 0,
    aba_all_league_2nd: 0,
    aba_all_def_1st: 0,
    aba_all_def_2nd: 0,
    aba_all_star_selections: 0,
    aba_all_star_mvp_count: 0,
    aba_rookie_of_year_count: 0,
    aba_championship_rings: 0,
    aba_scoring_titles: 0,
    aba_assist_titles: 0,
    aba_rebound_titles: 0,
  };
}

function normalizeAwardText(value: unknown) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function normalizeTeamNumber(value: unknown) {
  const normalized = String(value ?? "").trim();
  const numeric = normalized ? Number(normalized) : Number.NaN;

  return Number.isFinite(numeric) ? numeric : null;
}

function isConferenceFinalsMvpDescription(description: string) {
  return /\b(eastern|western)\s+conference\s+finals\b/.test(description);
}

function isNbaFinalsMvpDescription(description: string) {
  return (
    description.includes("most valuable player") &&
    !isConferenceFinalsMvpDescription(description) &&
    (/\bnba finals\b/.test(description) || description.includes("bill russell"))
  );
}

function isOfficialMvpDescription(description: string) {
  return (
    description.includes("nba most valuable player") &&
    !description.includes("estimated") &&
    !description.includes("retro") &&
    !description.includes("finals") &&
    !description.includes("all-star") &&
    !description.includes("cup") &&
    !description.includes("in-season tournament") &&
    !description.includes("sporting news") &&
    !description.includes("voting") &&
    !description.includes("ladder")
  );
}

function isOfficialMvpVotingDescription(description: string) {
  return (
    description.includes("nba most valuable player") &&
    description.includes("voting") &&
    !description.includes("finals") &&
    !description.includes("all-star") &&
    !description.includes("cup") &&
    !description.includes("in-season tournament") &&
    !description.includes("sporting news") &&
    !description.includes("ladder")
  );
}

function isEstimatedFinalsMvpDescription(description: string) {
  return (
    (description.includes("estimated") || description.includes("retro")) &&
    description.includes("finals") &&
    (description.includes("mvp") || description.includes("most valuable player"))
  );
}

function isEstimatedMvpDescription(description: string) {
  return (
    description.includes("estimated") &&
    description.includes("most valuable player") &&
    !description.includes("finals")
  );
}

function isEstimatedDpoyDescription(description: string) {
  return description.includes("estimated") && description.includes("defensive player of the year");
}

function applyAbaAwardToSeasonAccolades(
  accolades: Accolades,
  description: string,
  teamNumber: number | null,
) {
  if (
    description.includes("aba playoffs mvp") ||
    description.includes("aba playoff mvp") ||
    (description.includes("aba playoffs") && description.includes("most valuable player"))
  ) {
    accolades.aba_playoffs_mvp_count = (accolades.aba_playoffs_mvp_count ?? 0) + 1;
    return true;
  }

  if (
    description.includes("aba most valuable player") &&
    !description.includes("all-star") &&
    !description.includes("playoff")
  ) {
    accolades.aba_mvp_count = (accolades.aba_mvp_count ?? 0) + 1;
    return true;
  }

  if (description.includes("aba all-star") && description.includes("mvp")) {
    accolades.aba_all_star_mvp_count = (accolades.aba_all_star_mvp_count ?? 0) + 1;
    return true;
  }

  if (description.includes("aba all-star")) {
    accolades.aba_all_star_selections = (accolades.aba_all_star_selections ?? 0) + 1;
    return true;
  }

  if (description.includes("aba rookie of the year")) {
    accolades.aba_rookie_of_year_count = (accolades.aba_rookie_of_year_count ?? 0) + 1;
    return true;
  }

  if (description.includes("aba champion")) {
    accolades.aba_championship_rings = (accolades.aba_championship_rings ?? 0) + 1;
    return true;
  }

  if (description.includes("aba scoring title")) {
    accolades.aba_scoring_titles = (accolades.aba_scoring_titles ?? 0) + 1;
    return true;
  }

  if (description.includes("aba assist title")) {
    accolades.aba_assist_titles = (accolades.aba_assist_titles ?? 0) + 1;
    return true;
  }

  if (description.includes("aba rebound title") || description.includes("aba rebounding title")) {
    accolades.aba_rebound_titles = (accolades.aba_rebound_titles ?? 0) + 1;
    return true;
  }

  if (description.includes("all-aba") || description.includes("aba all-league")) {
    if (teamNumber === 1) accolades.aba_all_league_1st = (accolades.aba_all_league_1st ?? 0) + 1;
    if (teamNumber === 2) accolades.aba_all_league_2nd = (accolades.aba_all_league_2nd ?? 0) + 1;
    return true;
  }

  if (description.includes("aba all-defensive") || description.includes("aba all-defense")) {
    if (teamNumber === 1) accolades.aba_all_def_1st = (accolades.aba_all_def_1st ?? 0) + 1;
    if (teamNumber === 2) accolades.aba_all_def_2nd = (accolades.aba_all_def_2nd ?? 0) + 1;
    return true;
  }

  return false;
}

function applyAwardToSeasonAccolades(accolades: Accolades, award: AwardRow) {
  const description = normalizeAwardText(award.description);

  if (!description) {
    return;
  }

  const teamNumber = normalizeTeamNumber(award.all_nba_team_number);
  const endYear = seasonEndYear(award.season);

  if (applyAbaAwardToSeasonAccolades(accolades, description, teamNumber)) {
    return;
  }

  if (isEstimatedFinalsMvpDescription(description)) {
    if (endYear === null || endYear < OFFICIAL_FINALS_MVP_START_END_YEAR) {
      accolades.estimated_finals_mvp_count = (accolades.estimated_finals_mvp_count ?? 0) + 1;
    }
  } else if (isEstimatedDpoyDescription(description)) {
    if (endYear === null || endYear < OFFICIAL_DPOY_START_END_YEAR) {
      accolades.estimated_dpoy_count = (accolades.estimated_dpoy_count ?? 0) + 1;
    }
  } else if (isEstimatedMvpDescription(description)) {
    if (endYear === null || endYear < OFFICIAL_MVP_START_END_YEAR) {
      accolades.estimated_mvp_count = (accolades.estimated_mvp_count ?? 0) + 1;
    }
  } else if (isNbaFinalsMvpDescription(description)) {
    if (endYear === null || endYear >= OFFICIAL_FINALS_MVP_START_END_YEAR) {
      accolades.finals_mvp_count += 1;
    }
  } else if (description.includes("all-star") && description.includes("most valuable player")) {
    accolades.all_star_mvp_count = (accolades.all_star_mvp_count ?? 0) + 1;
  } else if (isOfficialMvpDescription(description)) {
    accolades.mvp_count += 1;
    accolades.top_3_mvp += 1;
    accolades.top_10_mvp += 1;
  } else if (description.includes("defensive player of the year") && !description.includes("voting")) {
    if (endYear === null || endYear >= OFFICIAL_DPOY_START_END_YEAR) {
      accolades.dpoy_count += 1;
      accolades.top_3_dpoy += 1;
    }
  } else if (description.includes("most improved player")) {
    accolades.most_improved = (accolades.most_improved ?? 0) + 1;
  } else if (description.includes("sixth man of the year")) {
    accolades["6moy"] = (accolades["6moy"] ?? 0) + 1;
  } else if (description.includes("rookie of the year") && !description.includes("sporting news")) {
    accolades.roy_won = true;
  } else if (description.includes("nba champion")) {
    accolades.championship_rings += 1;
  } else if (description.includes("olympic gold medal")) {
    accolades.olympic_gold_medals = (accolades.olympic_gold_medals ?? 0) + 1;
  } else if (description.includes("olympic silver medal")) {
    accolades.olympic_silver_medals = (accolades.olympic_silver_medals ?? 0) + 1;
  } else if (description.includes("olympic bronze medal")) {
    accolades.olympic_bronze_medals = (accolades.olympic_bronze_medals ?? 0) + 1;
  } else if (/(three-point|3-point|three point|3pt).*(contest|shootout).*(winner|champion)/.test(description)) {
    accolades.three_point_contest_wins = (accolades.three_point_contest_wins ?? 0) + 1;
  } else if (description.includes("nba all-star")) {
    accolades.all_star_selections += 1;
  } else if (description.includes("all-nba")) {
    if (teamNumber === 1) accolades.all_nba_1st += 1;
    if (teamNumber === 2) accolades.all_nba_2nd += 1;
    if (teamNumber === 3) accolades.all_nba_3rd += 1;
  } else if (description.includes("all-defensive team")) {
    if (teamNumber === 1) accolades.all_def_1st += 1;
    if (teamNumber === 2) accolades.all_def_2nd += 1;
  } else if (description.includes("all-rookie team")) {
    if (teamNumber === 1) accolades.all_rookie_1st = (accolades.all_rookie_1st ?? 0) + 1;
    if (teamNumber === 2) accolades.all_rookie_2nd = (accolades.all_rookie_2nd ?? 0) + 1;
  } else if (/(scoring title|scoring leader|points leader|points champion)/.test(description)) {
    accolades.scoring_titles += 1;
  } else if (/(assist title|assist leader|assists leader|assists champion)/.test(description)) {
    accolades.assist_titles += 1;
  } else if (/(rebound title|rebounding title|rebound leader|rebounds leader|rebounds champion)/.test(description)) {
    accolades.rebound_titles += 1;
  } else if (
    /(three-point title|three point title|3-point title|3 point title|three-point leader|three point leader|3-point leader|3 point leader|three-point champion|three point champion|3-point champion|3 point champion|three-pointers made leader|3-pointers made leader|3pm leader|fg3m leader)/.test(
      description,
    )
  ) {
    accolades.three_point_titles = (accolades.three_point_titles ?? 0) + 1;
  } else if (/(steal title|steals leader|steals champion)/.test(description)) {
    accolades.steal_titles += 1;
  } else if (/(block title|blocks leader|blocks champion)/.test(description)) {
    accolades.block_titles += 1;
  }

  if (isOfficialMvpVotingDescription(description)) {
    if (teamNumber && teamNumber <= 3) accolades.top_3_mvp += 1;
    if (teamNumber && teamNumber <= 10) accolades.top_10_mvp += 1;
  }

  if (
    description.includes("defensive player of the year") &&
    description.includes("voting") &&
    teamNumber &&
    teamNumber <= 3
  ) {
    accolades.top_3_dpoy += 1;
  }
}

function awardRowHasNoTeam(award: AwardRow) {
  return !award.team && !award.original_team && !award.team_name && !award.franchise_group;
}

function awardRowAppliesWithoutBlock(award: AwardRow, team: string) {
  if (awardRowHasNoTeam(award)) {
    return true;
  }

  return String(award.team || "").trim().toUpperCase() === team ||
    String(award.original_team || "").trim().toUpperCase() === team;
}

type ClassicBlockWithAwardRows = {
  award_rows?: AwardRow[];
};

export function singleSeasonAccoladesForSelection(
  player: Player,
  selection: TeamEra,
  season: CareerSeason,
): Accolades {
  const accolades = createEmptySeasonAccolades(season);
  const targetYear = seasonEndYear(season.season);

  if (targetYear === null) {
    return accolades;
  }

  const blocks = classicBlocksForSelection(player, selection) as ClassicBlockWithAwardRows[];
  const blockRows = blocks.flatMap((block) =>
    (block.award_rows ?? []).filter((award) => seasonEndYear(award.season) === targetYear),
  );
  const extraRawRows = (player.awards_raw ?? []).filter(
    (award) =>
      seasonEndYear(award.season) === targetYear &&
      (awardRowHasNoTeam(award) || (!blocks.length && awardRowAppliesWithoutBlock(award, selection.team))),
  );

  const seen = new Set<string>();

  for (const award of [...blockRows, ...extraRawRows]) {
    const key = [
      String(award.season ?? ""),
      normalizeAwardText(award.description),
      String(award.all_nba_team_number ?? ""),
    ].join("|");

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    applyAwardToSeasonAccolades(accolades, award);
  }

  return accolades;
}

function fallbackSeasonTieValue(season: CareerSeason) {
  const source = season as Record<string, unknown>;
  const games = Number(source.games_played ?? 0) || 0;
  const minutes = Number(source.minutes ?? 0) || 0;
  const ppg = Number(source.ppg ?? 0) || 0;

  return {
    games,
    minutes,
    ppg,
    year: seasonEndYear(season.season) ?? 0,
  };
}

function computeBestSeasonEntry(
  player: Player,
  selection: TeamEra,
  statsEngineConfig?: StatsEngineConfig,
): BestSeasonEntry | null {
  const seasons = careerSeasonsForPer100Selection(player, selection);

  if (!seasons.length) {
    return null;
  }

  const candidates = seasons.map((season) => {
    const scored = scorePer100Season(
      season,
      leagueAverageForPer100Season(statsEngineConfig, season.season),
    );
    const accolades = singleSeasonAccoladesForSelection(player, selection, season);
    const awardsScore = per100AccoladeScore(accolades);
    const statsScore = scored.score ?? 0;
    const seasonLabel = String(season.season ?? "").trim();
    const year = seasonEndYear(season.season);
    const yearLabel = year !== null ? String(year) : seasonLabel;

    return {
      accolades,
      awardsScore,
      missingScore: scored.score === null ? scored : null,
      mixedScore: Number((statsScore + awardsScore).toFixed(2)),
      season,
      seasonLabel,
      seasonScore: scored.score !== null ? scored : null,
      statsScore,
      yearLabel,
    } satisfies BestSeasonEntry;
  });

  const scoredCandidates = candidates.filter((candidate) => candidate.seasonScore !== null);

  if (scoredCandidates.length) {
    return scoredCandidates.sort((first, second) => {
      return (
        second.mixedScore - first.mixedScore ||
        second.statsScore - first.statsScore ||
        second.awardsScore - first.awardsScore ||
        (seasonEndYear(second.season.season) ?? 0) - (seasonEndYear(first.season.season) ?? 0)
      );
    })[0];
  }

  return candidates.sort((first, second) => {
    const a = fallbackSeasonTieValue(first.season);
    const b = fallbackSeasonTieValue(second.season);

    return (
      second.awardsScore - first.awardsScore ||
      b.games - a.games ||
      b.minutes - a.minutes ||
      b.ppg - a.ppg ||
      b.year - a.year
    );
  })[0];
}

export function bestSeasonEntryForSelection(
  player: Player | undefined,
  selection: TeamEra | undefined,
  statsEngineConfig?: StatsEngineConfig,
): BestSeasonEntry | null {
  if (!player || !selection) {
    return null;
  }

  if (!statsEngineConfig) {
    return computeBestSeasonEntry(player, selection, statsEngineConfig);
  }

  let cache = bestSeasonEntryCache.get(statsEngineConfig);

  if (!cache) {
    cache = new Map<string, BestSeasonEntry | null>();
    bestSeasonEntryCache.set(statsEngineConfig, cache);
  }

  const key = `${player.id}|${selection.team}|${getCanonicalEra(selection.era)}|${getAccoladeWeightsVersion()}`;

  if (cache.has(key)) {
    return cache.get(key) ?? null;
  }

  const entry = computeBestSeasonEntry(player, selection, statsEngineConfig);
  cache.set(key, entry);

  return entry;
}

function playerWithBestSeasonAccolades(
  player: Player,
  selection: TeamEra,
  statsEngineConfig?: StatsEngineConfig,
) {
  const entry = bestSeasonEntryForSelection(player, selection, statsEngineConfig);

  return entry ? { ...player, accolades: entry.accolades } : player;
}

function resolveBestSeasonDraftSelection(
  player: Player,
  selection: DraftSelection,
  statsEngineConfig: StatsEngineConfig,
): DraftSelection {
  const entry = bestSeasonEntryForSelection(player, selection, statsEngineConfig);

  return entry?.yearLabel ? { ...selection, eraLabel: entry.yearLabel } : selection;
}

function buildBestSeasonStatAchievements(
  entry: BestSeasonEntry | null,
  showAdjustedStats: boolean,
) {
  if (!entry) {
    return [];
  }

  if (!entry.seasonScore) {
    return fallbackPer100StatAchievementsForSeasons([entry.season], showAdjustedStats);
  }

  return buildPer100MetricAchievements(
    entry.seasonScore,
    rawPraForSeasons([entry.season]),
    showAdjustedStats,
    "Raw Pts + Rebs + Asts per game for this season",
  );
}

function buildBestSeasonAccoladeAchievements(
  player: Player,
  selection: TeamEra,
  statsEngineConfig: StatsEngineConfig,
) {
  return buildAccoladeAchievementsForPlayer(
    playerWithBestSeasonAccolades(player, selection, statsEngineConfig),
  );
}

function buildPlayerAchievements(
  player: Player,
  selection: DraftSelection,
  statsEngineConfig: StatsEngineConfig,
  showAdjustedStats: boolean,
) {
  const entry = bestSeasonEntryForSelection(player, selection, statsEngineConfig);

  return [
    ...buildBestSeasonStatAchievements(entry, showAdjustedStats),
    ...buildBestSeasonAccoladeAchievements(player, selection, statsEngineConfig),
  ];
}

function buildResultAchievements(
  player: Player,
  selection: DraftSelection,
  statsEngineConfig: StatsEngineConfig,
  showAdjustedStats: boolean,
) {
  const entry = bestSeasonEntryForSelection(player, selection, statsEngineConfig);

  return [
    ...buildPer100ResultMetricAchievements(
      entry?.seasonScore ?? null,
      entry ? rawPraForSeasons([entry.season]) : null,
      entry?.missingScore ?? null,
      showAdjustedStats,
      "Raw per-game season average",
    ),
    ...buildBestSeasonAccoladeAchievements(player, selection, statsEngineConfig),
  ];
}

function buildRosterFeedAchievements(
  player: Player,
  selection: DraftSelection,
  statsEngineConfig: StatsEngineConfig,
  showAdjustedStats: boolean,
  rosterSortMode?: RosterSortMode,
) {
  const entry = bestSeasonEntryForSelection(player, selection, statsEngineConfig);
  const statAchievements = buildBestSeasonStatAchievements(entry, showAdjustedStats);
  const accoladeAchievements = buildBestSeasonAccoladeAchievements(player, selection, statsEngineConfig);
  const topAccoladeAchievements = sortPer100AchievementsByScoreValue(accoladeAchievements).slice(0, 3);

  if (rosterSortMode === "stats") {
    return statAchievements;
  }

  if (rosterSortMode === "awards") {
    return accoladeAchievements;
  }

  return [...statAchievements, ...topAccoladeAchievements];
}

function buildAchievementTotals(
  slots: LineupSlot[],
  statsEngineConfig: StatsEngineConfig,
  showAdjustedStats: boolean,
) {
  const entries = slots.map((slot) => ({
    entry: bestSeasonEntryForSelection(slot.player, slot.selection, statsEngineConfig),
    player: slot.player,
    selection: slot.selection,
  }));
  const scoreRows = entries
    .map(({ entry }) =>
      entry?.seasonScore
        ? {
            rawPra: rawPraForSeasons([entry.season]),
            score: entry.seasonScore,
          }
        : null,
    )
    .filter((row): row is { rawPra: RawPraLine | null; score: WeightedPer100SeasonScore } => Boolean(row));
  const playersWithAccolades = entries.map(({ entry, player }) =>
    entry ? { ...player, accolades: entry.accolades } : player,
  );

  return buildPer100LineupAchievementTotals(scoreRows, playersWithAccolades, showAdjustedStats);
}

function playerBestSeasonStatsScore(
  player: Player | undefined,
  selection: TeamEra | undefined,
  statsEngineConfig?: StatsEngineConfig,
) {
  return bestSeasonEntryForSelection(player, selection, statsEngineConfig)?.statsScore ?? 0;
}

function playerBestSeasonAwardsScore(
  player: Player | undefined,
  selection: TeamEra | undefined,
  statsEngineConfig?: StatsEngineConfig,
) {
  return bestSeasonEntryForSelection(player, selection, statsEngineConfig)?.awardsScore ?? 0;
}

function playerBestSeasonMixedScore(
  player: Player | undefined,
  selection: TeamEra | undefined,
  statsEngineConfig?: StatsEngineConfig,
) {
  return bestSeasonEntryForSelection(player, selection, statsEngineConfig)?.mixedScore ?? 0;
}

function lineupSlotScore(
  slot: LineupSlot | undefined,
  assignedPosition: Position,
  statsEngineConfig?: StatsEngineConfig,
) {
  if (!slot) {
    return 0;
  }

  return Number(
    (
      playerBestSeasonMixedScore(slot.player, slot.selection, statsEngineConfig) *
      per100PositionScoreMultiplier(slot.player, assignedPosition)
    ).toFixed(2),
  );
}

function positionBonusForSlot(
  slot: LineupSlot | undefined,
  assignedPosition: Position,
  statsEngineConfig?: StatsEngineConfig,
): PositionBonus | undefined {
  if (!slot) {
    return undefined;
  }

  const baseScore = playerBestSeasonMixedScore(slot.player, slot.selection, statsEngineConfig);
  const multiplier = per100PositionScoreMultiplier(slot.player, assignedPosition);
  const points = Number((baseScore * multiplier - baseScore).toFixed(2));

  return points > 0 ? { multiplier, points } : undefined;
}

export const bestSeasonCourtConfig = {
  mode: "best-season",
  logoLabel: "BEST SEASON",
  scoreLabel: "BEST SEASON Score",
  resultStorageKey: BEST_SEASON_RESULT_STORAGE_KEY,
  resultsPath: "/best-season/results",
  returnPath: "/best-season",
  resultModeLabel: "BEST SEASON Mode",
  howTo: {
    content: BEST_SEASON_HOW_TO,
    storageKey: HOW_TO_STORAGE_KEYS.bestSeason,
  },
  seasonTiers: CLASSIC_SEASON_TIERS,
  usesStatsEngineConfig: true,
  supportsAdjustedStats: true,
  courtAchievementLimit: 3,
  badgeScoreWeights: CLASSIC_BADGE_SCORE_WEIGHTS_BY_ID,
  rosterSortOptions: PER100_ROSTER_SORT_OPTIONS,
  defaultRosterSortMode: "mixed",
  resolveDraftSelection: resolveBestSeasonDraftSelection,
  rosterSummaryText: (team, eraLabel) =>
    `Showing each player's best ${team} season during the ${eraLabel}.`,
  buildAchievementTotals,
  buildPlayerAchievements,
  buildResultAchievements,
  buildRosterFeedAchievements,
  rosterSortScores: {
    mixed: playerBestSeasonMixedScore,
    stats: playerBestSeasonStatsScore,
    awards: playerBestSeasonAwardsScore,
  },
  eraOptionsForTeam: per100EraOptionsForTeam,
  lineupSlotScore,
  playerScore: playerBestSeasonMixedScore,
  playerHasRecordedTeamEra: per100PlayerHasRecordedTeamEra,
  positionBonusForSlot,
} satisfies GameCourtConfig;
