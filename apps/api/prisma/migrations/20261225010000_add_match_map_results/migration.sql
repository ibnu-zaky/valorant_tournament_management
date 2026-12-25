CREATE TABLE "match_map_results" (
    "id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "map_name" TEXT NOT NULL,
    "team_a_score" INTEGER NOT NULL,
    "team_b_score" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "match_map_results_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "match_map_results_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "idx_match_map_results_match_id" ON "match_map_results"("match_id");

ALTER TABLE "player_match_stats" ADD COLUMN "map_result_id" TEXT;
ALTER TABLE "player_match_stats" ADD CONSTRAINT "player_match_stats_map_result_id_fkey" FOREIGN KEY ("map_result_id") REFERENCES "match_map_results"("id") ON DELETE CASCADE ON UPDATE CASCADE;
