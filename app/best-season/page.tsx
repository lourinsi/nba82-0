"use client";

import GameCourt from "../GameCourt";
import { bestSeasonCourtConfig } from "./bestSeasonGameConfig";

export default function BestSeasonPage() {
  return <GameCourt config={bestSeasonCourtConfig} />;
}
