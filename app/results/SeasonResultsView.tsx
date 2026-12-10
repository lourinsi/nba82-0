"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { teamThemeStyle } from "../all-time/teamStyles";
import {
  adjustedStatsSnapshot,
  colorModeSnapshot,
  setGameHeaderState,
  subscribeToAdjustedStats,
  subscribeToColorMode,
} from "../clientPreferences";

type Position = "PG" | "SG" | "SF" | "PF" | "C";
export type ResultAchievement = {
  id: string;
  value: string;
  label: string;
  title?: string;
  scoreValue?: number;
};
type SeasonProjection = {
  score: number;
  wins: number;
  losses: number;
  tier: string;
  description: string;
};
type DraftSelection = {
  team: string;
  era?: string;
  eraLabel: string;
};
type PositionBonus = {
  label?: string;
  multiplier: number;
  points: number;
};
type ScoreBonus = {
  label?: string;
  multiplier: number;
  points: number;
};
type ResultSalaryInfo = {
  paidPrice?: number;
  reservePrice?: number;
};
type ResultPlayer = {
  position: Position;
  player: {
    id: string;
    name: string;
    displayName?: string;
  };
  selection?: DraftSelection;
  scoreContribution?: number;
  baseScore?: number;
  eligiblePositions?: Position[];
  emptySlot?: boolean;
  fitLabel?: string;
  achievements: ResultAchievement[];
  originalAchievements?: ResultAchievement[];
  adjustedAchievements?: ResultAchievement[];
  positionAdjustedScore?: number;
  positionBonus?: PositionBonus;
  primaryPosition?: Position | null;
  salary?: ResultSalaryInfo;
  scoreBonus?: ScoreBonus;
};
type ResultPayload = {
  mode: string;
  selectedTeam: string;
  selectedEraLabel: string;
  resultModeLabel?: string;
  resultSummary?: Array<{ label: string; value: string }>;
  returnPath?: string;
  draftBaseScore?: number;
  finalOptimizedScore?: number;
  simulationResult: SeasonProjection;
  lineup: ResultPlayer[];
  totals: ResultAchievement[];
  originalTotals?: ResultAchievement[];
  adjustedTotals?: ResultAchievement[];
};
type ResultBadgeMeta = {
  symbol: string;
  variant: string;
  description: string;
  featured?: boolean;
};

type SeasonResultsConfig = {
  achievementTitleById: Record<string, string>;
  defaultModeLabel: string;
  defaultReturnPath: string;
  emptyButtonLabel: string;
  emptyTitle: string;
  expectedMode: string;
  hiddenAchievementIds?: readonly string[];
  resultBadgeMetaById?: Record<string, ResultBadgeMeta>;
  resultBadgeScoreWeightById?: Record<string, number>;
  showAdjustedStats?: boolean;
  storageKey: string;
};

function readStoredResult(storageKey: string, expectedMode: string) {
  try {
    const raw = sessionStorage.getItem(storageKey);

    if (!raw) {
      return null;
    }

    const payload = JSON.parse(raw) as ResultPayload;

    return payload.mode === expectedMode && payload.simulationResult && Array.isArray(payload.lineup)
      ? payload
      : null;
  } catch {
    return null;
  }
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

function formatLegacyScore(score: number) {
  return Number.isInteger(score) ? String(score) : score.toFixed(1);
}

function formatSignedBoostPercent(multiplier: number) {
  const percent = Math.round((multiplier - 1) * 100);

  if (percent > 0) {
    return `+${percent}%`;
  }

  return `${percent}%`;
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

const RESULT_FEATURED_BADGE_VISIBLE_LIMIT = 8;

export default function SeasonResultsView({ config }: { config: SeasonResultsConfig }) {
  const router = useRouter();
  const [payload, setPayload] = useState<ResultPayload | null>(null);
  const [loaded, setLoaded] = useState(false);
  const lightMode = useSyncExternalStore(subscribeToColorMode, colorModeSnapshot, () => false);
  const adjustedStatsEnabled = useSyncExternalStore(subscribeToAdjustedStats, adjustedStatsSnapshot, () => false);
  const pageClassName = `season-result-page ${lightMode ? "season-result-page-light" : "season-result-page-dark"}`;
  const hiddenAchievementIds = new Set(config.hiddenAchievementIds ?? []);
  const resultBadgeMetaById = config.resultBadgeMetaById ?? {};
  const resultBadgeScoreWeightById = config.resultBadgeScoreWeightById ?? {};
  const canShowBadges = Object.keys(resultBadgeMetaById).length > 0;

  function achievementTitle(achievement: ResultAchievement) {
    return (
      achievement.title ||
      config.achievementTitleById[achievement.id] ||
      `${achievement.label}: ${achievement.value}`
    );
  }

  function visibleAchievements(achievements: ResultAchievement[]) {
    return achievements.filter((achievement) => !hiddenAchievementIds.has(achievement.id));
  }

  function resultBadgeTooltip(achievement: ResultAchievement) {
    return `${achievement.value} ${resultBadgeMetaById[achievement.id]?.description ?? achievement.label}`;
  }

  function resultBadgeScore(achievement: ResultAchievement) {
    return typeof achievement.scoreValue === "number" && Number.isFinite(achievement.scoreValue)
      ? achievement.scoreValue
      : achievementBadgeCountNumber(achievement.value) * (resultBadgeScoreWeightById[achievement.id] ?? 0);
  }

  function isFeaturedResultBadgeAchievement(achievement: ResultAchievement) {
    return Boolean(resultBadgeMetaById[achievement.id]?.featured);
  }

  function reserveFeaturedResultBadgeAchievements(achievements: ResultAchievement[]) {
    const featuredAchievements = achievements.filter(isFeaturedResultBadgeAchievement);

    if (featuredAchievements.length === 0 || achievements.length <= RESULT_FEATURED_BADGE_VISIBLE_LIMIT) {
      return achievements;
    }

    const regularLimit = Math.max(RESULT_FEATURED_BADGE_VISIBLE_LIMIT - featuredAchievements.length, 0);
    const regularAchievements = achievements.filter((achievement) => !isFeaturedResultBadgeAchievement(achievement));

    return [
      ...regularAchievements.slice(0, regularLimit),
      ...featuredAchievements,
      ...regularAchievements.slice(regularLimit),
    ];
  }

  function prioritizeResultBadgeAchievements(achievements: ResultAchievement[]) {
    const sortedAchievements = [...achievements].sort((first, second) => {
      const priorityDelta = resultBadgeScore(second) - resultBadgeScore(first);

      if (priorityDelta) {
        return priorityDelta;
      }

      const countDelta = achievementBadgeCountNumber(second.value) - achievementBadgeCountNumber(first.value);

      if (countDelta) {
        return countDelta;
      }

      return achievementTitle(first).localeCompare(achievementTitle(second));
    });

    return reserveFeaturedResultBadgeAchievements(sortedAchievements);
  }

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setPayload(readStoredResult(config.storageKey, config.expectedMode));
      setLoaded(true);
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [config.expectedMode, config.storageKey]);

  useEffect(() => {
    setGameHeaderState({
      eyebrow: "Season Results",
      resetDisabled: false,
      resetLabel: "Back to court",
      showAdjustedStatsToggle: Boolean(config.showAdjustedStats),
      showReset: false,
      title: config.defaultModeLabel,
    });

    return () => setGameHeaderState(null);
  }, [config.defaultModeLabel, config.showAdjustedStats]);

  function goBack() {
    router.push(payload?.returnPath ?? config.defaultReturnPath);
  }

  function goHome() {
    sessionStorage.removeItem(config.storageKey);
    router.push("/");
  }

  if (!loaded) {
    return <main className={pageClassName} />;
  }

  if (!payload) {
    return (
      <main className={pageClassName}>
        <div className="season-result-shell">
          <header className="season-result-header">
            <Link className="season-result-logo" href="/" aria-label="Go to home">
              <img src="/logo.svg" alt="82-0" className="h-14 w-auto block" />
            </Link>
            <h1>{config.emptyTitle}</h1>
          </header>

          <section className="season-result-empty">
            <p>No simulated season found.</p>
            <button type="button" onClick={goBack}>
              {config.emptyButtonLabel}
            </button>
          </section>
        </div>
      </main>
    );
  }

  const { lineup, selectedEraLabel, selectedTeam, simulationResult, totals } = payload;
  const canToggleStats =
    Boolean(config.showAdjustedStats) &&
    Boolean(payload.originalTotals?.length || payload.adjustedTotals?.length) &&
    lineup.some((entry) => entry.originalAchievements?.length || entry.adjustedAchievements?.length);
  const showAdjustedStats = canToggleStats && adjustedStatsEnabled;
  const displayTotals = visibleAchievements(
    showAdjustedStats ? payload.adjustedTotals ?? totals : payload.originalTotals ?? totals,
  );

  return (
    <main className={pageClassName}>
      <div className="season-result-shell">
        <header className="season-result-header">
          <Link className="season-result-logo" href="/" aria-label="Go to home">
            <img src="/logo.svg" alt="82-0" className="h-14 w-auto block" />
          </Link>
          <h1>Can you go 82-0?</h1>
        </header>

        <section className="season-result-card">
          <div className="season-result-hero">
            <div className="season-result-hero-top">
              <div className="season-result-record-block">
                <p className="season-result-mode">{payload.resultModeLabel ?? config.defaultModeLabel}</p>
                <p className="season-result-kicker">Projected Record</p>
                <p className="season-result-record">
                  {simulationResult.wins}
                  <span>-</span>
                  {simulationResult.losses}
                </p>
              </div>
              <div
                className="season-result-score-summary"
                aria-label={`Team points ${formatLegacyScore(simulationResult.score)}`}
              >
                <span>Team Pts</span>
                <strong>{formatLegacyScore(simulationResult.score)}</strong>
              </div>
            </div>
            <p className="season-result-tier">
              {simulationResult.tier} <span>{formatLegacyScore(simulationResult.score)} pts</span>
            </p>
          </div>

          <p className="season-result-description">{simulationResult.description}</p>

          {payload.resultSummary?.length ? (
            <div className="season-result-summary-grid" aria-label="Result summary">
              {payload.resultSummary.map((item) => (
                <span className="season-result-summary-item" key={`${item.label}-${item.value}`}>
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                </span>
              ))}
            </div>
          ) : null}
        </section>

        <div className="season-result-actions">
          <button
            className="h-11 rounded-lg border border-white/12 bg-white/[0.06] px-4 text-sm font-black text-white transition hover:border-white/25 hover:bg-white/[0.1]"
            type="button"
            onClick={goBack}
          >
            Back to Court
          </button>
          <button
            className="h-11 rounded-lg border border-[#ff8a2a]/45 bg-[#ff8a2a] px-4 text-sm font-black text-[#15171f] transition hover:bg-[#ffb13d]"
            type="button"
            onClick={goHome}
          >
            Go Home
          </button>
        </div>

        <section className="season-result-board">
          <div className="grid gap-3">
            {lineup.map((entry) => {
              const achievements = showAdjustedStats
                ? entry.adjustedAchievements ?? entry.achievements
                : entry.originalAchievements ?? entry.achievements;

              return (
                <ResultPlayerRow
                  key={entry.position}
                  achievements={achievements}
                  achievementTitle={achievementTitle}
                  canShowBadges={canShowBadges}
                  fallbackEraLabel={selectedEraLabel}
                  fallbackTeam={selectedTeam}
                  player={entry.player}
                  position={entry.position}
                  fitLabel={entry.fitLabel}
                  positionBonus={entry.positionBonus}
                  prioritizeResultBadgeAchievements={prioritizeResultBadgeAchievements}
                  resultBadgeMetaById={resultBadgeMetaById}
                  resultBadgeTooltip={resultBadgeTooltip}
                  scoreContribution={entry.scoreContribution}
                  scoreBonus={entry.scoreBonus}
                  selection={entry.selection}
                  visibleAchievements={visibleAchievements}
                />
              );
            })}
          </div>

          <div className="result-totals">
            <div className="result-totals-label">
              <span>Lineup Totals</span>
              <span>{displayTotals.length} categories</span>
            </div>
            <AchievementStrip achievements={displayTotals} achievementTitle={achievementTitle} />
          </div>
        </section>
      </div>
    </main>
  );
}

function ResultPlayerRow({
  achievements,
  achievementTitle,
  canShowBadges,
  fallbackEraLabel,
  fallbackTeam,
  fitLabel,
  player,
  position,
  positionBonus,
  prioritizeResultBadgeAchievements,
  resultBadgeMetaById,
  resultBadgeTooltip,
  scoreContribution,
  scoreBonus,
  selection,
  visibleAchievements,
}: {
  achievements: ResultAchievement[];
  achievementTitle: (achievement: ResultAchievement) => string;
  canShowBadges: boolean;
  fallbackEraLabel: string;
  fallbackTeam: string;
  fitLabel?: string;
  player: { id: string; name: string; displayName?: string };
  position: Position;
  positionBonus?: PositionBonus;
  prioritizeResultBadgeAchievements: (achievements: ResultAchievement[]) => ResultAchievement[];
  resultBadgeMetaById: Record<string, ResultBadgeMeta>;
  resultBadgeTooltip: (achievement: ResultAchievement) => string;
  scoreContribution?: number;
  scoreBonus?: ScoreBonus;
  selection?: DraftSelection;
  visibleAchievements: (achievements: ResultAchievement[]) => ResultAchievement[];
}) {
  const displaySelection = {
    team: selection?.team ?? fallbackTeam,
    eraLabel: selection?.eraLabel ?? fallbackEraLabel,
  };
  const positionBoost = positionBonus ?? null;
  const positionBoostTone =
    positionBoost && positionBoost.points > 0
      ? "positive"
      : positionBoost && positionBoost.points < 0
        ? "negative"
        : "neutral";
  const positionBoostLabel =
    fitLabel ||
    positionBoost?.label ||
    (positionBoost && positionBoost.points > 0
      ? `Primary Fit ${formatSignedBoostPercent(positionBoost.multiplier)}`
      : positionBoost && positionBoost.points < 0
        ? `Out of Position ${formatSignedBoostPercent(positionBoost.multiplier)}`
        : "Secondary Fit");
  const contribution =
    typeof scoreContribution === "number" && Number.isFinite(scoreContribution) ? scoreContribution : null;
  const displayAchievements = visibleAchievements(achievements);
  const badgeAchievements = canShowBadges
    ? prioritizeResultBadgeAchievements(
        displayAchievements.filter((achievement) => resultBadgeMetaById[achievement.id]),
      )
    : [];
  const stripAchievements = canShowBadges
    ? displayAchievements.filter((achievement) => !resultBadgeMetaById[achievement.id])
    : displayAchievements;

  return (
    <div className="result-player-row" style={teamThemeStyle(displaySelection.team)}>
      {badgeAchievements.length || (canShowBadges && contribution !== null) ? (
        <ResultAccoladeBadges
          achievements={badgeAchievements}
          contribution={contribution}
          resultBadgeMetaById={resultBadgeMetaById}
          resultBadgeTooltip={resultBadgeTooltip}
        />
      ) : null}
      {positionBoost ? (
        <span
          aria-label={`${positionBoostLabel}: ${formatSignedBoostPercent(positionBoost.multiplier)}.`}
          className={`result-position-boost result-position-boost-${positionBoostTone}`}
          tabIndex={0}
        >
          <span>fit</span>
          <span>{formatSignedBoostPercent(positionBoost.multiplier)}</span>
          <span className="result-position-boost-tooltip" role="tooltip">
            {positionBoostLabel}
          </span>
        </span>
      ) : null}
      {scoreBonus ? (
        <span
          aria-label={`${scoreBonus.label ?? "Score bonus"}: ${formatSignedBoostPercent(scoreBonus.multiplier)}.`}
          className="result-position-boost result-score-bonus result-position-boost-positive"
          tabIndex={0}
        >
          <span>snipe</span>
          <span>{formatSignedBoostPercent(scoreBonus.multiplier)}</span>
          <span className="result-position-boost-tooltip" role="tooltip">
            {scoreBonus.label ?? "Snipe Bonus"}
          </span>
        </span>
      ) : null}

      <div className="grid min-w-0 grid-cols-[64px_minmax(0,1fr)] items-center gap-4">
        <span className="result-player-token" aria-hidden="true">
          <span>{playerInitials(player.name)}</span>
          <span>{position}</span>
        </span>
        <span className="min-w-0">
          <span className="block truncate text-lg font-black text-white">{player.displayName ?? player.name}</span>
          <span className="result-player-meta mt-1 block truncate text-sm font-semibold">
            {displaySelection.team} - {displaySelection.eraLabel}
          </span>
          {!canShowBadges && contribution !== null ? (
            <span className="result-player-score">
              <span>{formatLegacyScore(contribution)}</span>
              <span>pts</span>
            </span>
          ) : null}
        </span>
      </div>

      {stripAchievements.length ? (
        <AchievementStrip achievements={stripAchievements} achievementTitle={achievementTitle} />
      ) : null}
    </div>
  );
}

function ResultAccoladeBadges({
  achievements,
  contribution,
  resultBadgeMetaById,
  resultBadgeTooltip,
}: {
  achievements: ResultAchievement[];
  contribution: number | null;
  resultBadgeMetaById: Record<string, ResultBadgeMeta>;
  resultBadgeTooltip: (achievement: ResultAchievement) => string;
}) {
  return (
    <span
      className="result-accolade-badges"
      aria-label={[
        ...achievements.map((item) => `${item.value} ${item.label}`),
        ...(contribution !== null ? [`${formatLegacyScore(contribution)} points`] : []),
      ].join(", ")}
    >
      {achievements.map((achievement) => {
        const badge = resultBadgeMetaById[achievement.id];
        const count = achievementBadgeCount(achievement.value);

        return (
          <span
            aria-label={`${achievement.value} ${achievement.label}. ${resultBadgeTooltip(achievement)}`}
            className={`result-award-badge court-achievement-badge court-achievement-badge-${badge.variant}`}
            data-tooltip={resultBadgeTooltip(achievement)}
            key={achievement.id}
            tabIndex={0}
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
      {contribution !== null ? (
        <span className="result-badge-score">
          <span>{formatLegacyScore(contribution)}</span>
          <span>pts</span>
        </span>
      ) : null}
    </span>
  );
}

function AchievementStrip({
  achievements,
  achievementTitle,
}: {
  achievements: ResultAchievement[];
  achievementTitle: (achievement: ResultAchievement) => string;
}) {
  if (achievements.length === 0) {
    return <span className="achievement-strip achievement-strip-empty" aria-hidden="true" />;
  }

  return (
    <span
      className="achievement-strip flex overflow-x-auto whitespace-nowrap pb-1 min-w-0"
      aria-label={achievements.map((item) => `${item.value} ${item.label}`).join(", ")}
    >
      {achievements.map((achievement) => (
        <span
          aria-label={`${achievement.value} ${achievement.label}. ${achievementTitle(achievement)}`}
          className={`achievement-stat achievement-stat-${achievement.id} flex-shrink-0`}
          data-tooltip={achievementTitle(achievement)}
          key={achievement.id}
          title={achievementTitle(achievement)}
        >
          <span className="achievement-value">{achievement.value}</span>
          <span className="achievement-label">{achievement.label}</span>
        </span>
      ))}
    </span>
  );
}
