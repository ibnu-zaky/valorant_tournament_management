ALTER TABLE "registrations"
ADD COLUMN "rank_weight" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX "uniq_match_map_results_match_id_map_name"
ON "match_map_results"("match_id", "map_name");
