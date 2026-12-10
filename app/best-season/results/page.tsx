import {
  ACHIEVEMENT_TITLE_BY_ID,
  RESULT_BADGE_META_BY_ID,
  RESULT_BADGE_SCORE_WEIGHT_BY_ID,
} from "../../achievementMeta";
import SeasonResultsView from "../../results/SeasonResultsView";

const BEST_SEASON_RESULT_STORAGE_KEY = "nba82_best_season_result";

export default function BestSeasonResultsPage() {
  return (
    <SeasonResultsView
      config={{
        achievementTitleById: ACHIEVEMENT_TITLE_BY_ID,
        defaultModeLabel: "BEST SEASON Mode",
        defaultReturnPath: "/best-season",
        emptyButtonLabel: "Build BEST SEASON Team",
        emptyTitle: "BEST SEASON Results",
        expectedMode: "best-season",
        resultBadgeMetaById: RESULT_BADGE_META_BY_ID,
        resultBadgeScoreWeightById: RESULT_BADGE_SCORE_WEIGHT_BY_ID,
        showAdjustedStats: true,
        storageKey: BEST_SEASON_RESULT_STORAGE_KEY,
      }}
    />
  );
}
