const RANKS = Object.freeze([
  "IRON_1", "IRON_2", "IRON_3",
  "BRONZE_1", "BRONZE_2", "BRONZE_3",
  "SILVER_1", "SILVER_2", "SILVER_3",
  "GOLD_1", "GOLD_2", "GOLD_3",
  "PLATINUM_1", "PLATINUM_2", "PLATINUM_3",
  "DIAMOND_1", "DIAMOND_2", "DIAMOND_3",
  "ASCENDANT_1", "ASCENDANT_2", "ASCENDANT_3",
  "IMMORTAL_1", "IMMORTAL_2", "IMMORTAL_3",
  "RADIANT",
]);

const RANK_WEIGHTS = Object.freeze(
  Object.fromEntries(RANKS.map((rank, index) => [rank, index + 1])),
);

const PROTOTYPE_MAPS = Object.freeze([
  "Haven", "Lotus", "Ascent", "Bind", "Icebox", "Sunset", "Abyss", "Pearl",
]);

const MATCH_STATUSES = Object.freeze(["SCHEDULED", "VETO", "LIVE", "COMPLETED"]);
const TOURNAMENT_STATUSES = Object.freeze(["OPEN", "ONGOING", "COMPLETED"]);

const domain = Object.freeze({
  RANKS,
  RANK_WEIGHTS,
  PROTOTYPE_MAPS,
  MATCH_STATUSES,
  TOURNAMENT_STATUSES,
});

if (typeof module !== "undefined" && module.exports) {
  module.exports = domain;
}
if (typeof window !== "undefined") {
  window.TournamentDomain = domain;
}
