type RankTuple = readonly [
  "IRON_1", "IRON_2", "IRON_3",
  "BRONZE_1", "BRONZE_2", "BRONZE_3",
  "SILVER_1", "SILVER_2", "SILVER_3",
  "GOLD_1", "GOLD_2", "GOLD_3",
  "PLATINUM_1", "PLATINUM_2", "PLATINUM_3",
  "DIAMOND_1", "DIAMOND_2", "DIAMOND_3",
  "ASCENDANT_1", "ASCENDANT_2", "ASCENDANT_3",
  "IMMORTAL_1", "IMMORTAL_2", "IMMORTAL_3",
  "RADIANT"
];

type MatchStatusTuple = readonly ["SCHEDULED", "VETO", "LIVE", "COMPLETED"];
type TournamentStatusTuple = readonly ["OPEN", "ONGOING", "COMPLETED"];

declare const domain: {
  readonly RANKS: RankTuple;
  readonly RANK_WEIGHTS: Readonly<Record<RankTuple[number], number>>;
  readonly PROTOTYPE_MAPS: readonly ["Haven", "Lotus", "Ascent", "Bind", "Icebox", "Sunset", "Abyss", "Pearl"];
  readonly MATCH_STATUSES: MatchStatusTuple;
  readonly TOURNAMENT_STATUSES: TournamentStatusTuple;
};

export = domain;
