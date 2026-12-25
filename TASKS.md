# TASKS

Format rules (the loop parses this file):
- One task per top-level line starting exactly with `- [ ]` (open), `- [x]` (done) or `- [!]` (blocked).
- Put details and acceptance criteria on indented lines under the task (4 spaces). Indented lines are never counted as tasks.
- Tag the area: `[express]`, `[next]`, `[python]`, `[contract]`.
- Keep each task small enough for ONE iteration (roughly <= 1 hour of human work, <= ~10 files).
- Order matters: the loop takes the first open task.

## Phase 1 — Core Tournament Engine

- [x] [express] Monorepo setup: docker-compose, package.json, tsconfig, .env.example, README
    Acceptance:
    - docker-compose.yml with postgres, api, web, ocr-worker services on bridge network
    - apps/api/package.json (Express, Socket.io, Prisma, Zod, JWT, bcrypt)
    - apps/web/package.json (Next.js 14, Tailwind, Socket.io-client, Prisma Client)
    - services/ocr-worker/requirements.txt (FastAPI, Uvicorn, OpenCV, RapidOCR, Pillow, Pydantic)
    - .env.example with DATABASE_URL, JWT_SECRET, OCR_SERVICE_URL, PORT, API_PORT
    - README.md with project overview, quick start, directory structure
    - verify.sh passes (lint, typecheck for both packages)

- [x] [express] Prisma schema: users, tournaments, teams, team_members, matches, player_match_stats, activity_log
    Acceptance:
    - apps/api/prisma/schema.prisma with 7 models + 6 enums (Role, TournamentFormat, RegistrationMode, TournamentStatus, MatchStatus, CurrentRank 25 values)
    - Unique constraints on users.email, users.username
    - Nullable team_a_id, team_b_id for bye handling
    - Compound unique index on team_members(team_id, user_id)
    - Index on teams.captain_id
    - npx prisma generate succeeds; npx prisma migrate dev --name init applies cleanly
    - apps/api/src/lib/prisma.ts singleton client
    - postinstall script in package.json

- [x] [express] Auth endpoints: POST /auth/register, POST /auth/login, GET /auth/me
    Acceptance:
    - Zod schemas for register (username, email, password, riot_id, current_rank) and login (email, password)
    - bcrypt password hashing, JWT sign/verify (access 15m, refresh 7d in httpOnly cookies)
    - Register: creates user with PLAYER role, rank_weight from CurrentRank enum
    - Login: verifies password, sets access + refresh cookies
    - GET /auth/me: returns user from JWT
    - Auth middleware verifies JWT, attaches user to request
    - Role middleware checks user.role === 'ADMIN'
    - Feature tests: register success, duplicate email/username/riot_id rejected, login success, wrong password rejected, me returns user, expired token rejected

- [x] [express] User profile: GET /users/me, PATCH /users/me, PATCH /users/me/rank
    Acceptance:
    - GET /users/me returns profile with rank_weight
    - PATCH /users/me updates username, email, riot_id (unique checks)
    - PATCH /users/me/rank updates current_rank + rank_weight (enum validation)
    - ActivityLog entries for profile updates
    - Tests: profile fetch, update, rank change, uniqueness conflicts

- [x] [next] Frontend auth: login page, register page, AuthContext
    Acceptance:
    - apps/web/src/app/(auth)/login/page.tsx with React Hook Form + Zod validation
    - apps/web/src/app/(auth)/register/page.tsx with form validation
    - AuthContext: persists tokens in httpOnly cookies, auto-refresh, logout
    - Protected routes redirect to login; auth pages redirect to dashboard if logged in
    - TypeScript compiles, lint passes

- [x] [express] Tournament CRUD (Admin): POST/GET/PATCH /tournaments, PATCH /tournaments/:id/status
    Acceptance:
    - Zod schema: title, description, format (KNOCKOUT_SINGLE|KNOCKOUT_DOUBLE|LEAGUE|VCT_HYBRID), registration_mode (PARTY_ONLY|SOLO_DUO_BALANCED|HYBRID), rules_json optional
    - Admin role guard on all endpoints
    - Status transition validation: OPEN → ONGOING → COMPLETED only forward
    - ActivityLog entries for all mutations
    - Tests: create, list, get, update, invalid status transition rejected, non-admin forbidden

- [x] [next] Admin tournament pages: list, create, edit
    Acceptance:
    - apps/web/src/app/(admin)/tournaments/page.tsx with status badges
    - apps/web/src/app/(admin)/tournaments/new/page.tsx with format + registration_mode selectors
    - apps/web/src/app/(admin)/tournaments/[id]/edit/page.tsx
    - TournamentForm component with validation
    - TypeScript compiles, lint passes

- [x] [express] Player registration: POST /tournaments/:id/register/party, POST /tournaments/:id/register/solo
    Acceptance:
    - Party: captain_id + 5 member_riot_ids + 0-2 sub_riot_ids; validates all users exist; creates Team + TeamMember
    - Solo/Duo: riot_id + optional duo_partner_riot_id; creates pending registrant
    - Tournament must be status=OPEN; registration_mode allows the type
    - ActivityLog entries
    - Tests: party registration success/validation, solo registration, duo registration, duplicate registration rejected, closed tournament rejected

- [x] [next] Public tournament list + registration pages
    Acceptance:
    - apps/web/src/app/tournaments/page.tsx (filter status=OPEN)
    - apps/web/src/app/tournaments/[id]/page.tsx detail
    - apps/web/src/app/tournaments/[id]/register/party/page.tsx with 5 main + 2 sub Riot ID autocomplete
    - apps/web/src/app/tournaments/[id]/register/solo/page.tsx with optional duo partner
    - TypeScript compiles, lint passes

- [x] [express] Auto-balancer: POST /tournaments/:id/balance (snake-draft greedy)
    Acceptance:
    - Sorts solo/duo registrants by rank_weight desc
    - Assigns each to team with lowest current total weight (duos = combined weight)
    - Creates Team + TeamMember records with avg_rank_weight
    - Admin only; validates min 5 registrants
    - Returns created teams with avg weights
    - Unit tests: 10 players (2 teams), 15 players (3 teams), duos, weight distribution std dev minimized

- [x] [next] Admin balance page
    Acceptance:
    - apps/web/src/app/admin/tournaments/[id]/balance/page.tsx
    - Shows registrants list, "Run Balancer" button, preview teams with avg rank weight
    - TypeScript compiles, lint passes

- [x] [express] Knockout bracket: POST /tournaments/:id/generate-bracket (single + double elim)
    Acceptance:
    - Generates bracket for powers of 2 (4,8,16,32) with bye handling for non-powers-of-2
    - Seeding by team avg_rank_weight desc (top seeds get byes)
    - Single elim: creates Match records with round_number, match_order
    - Double elim: upper + lower bracket, tracks winner/loser progression, grand final with bracket reset
    - ActivityLog entries
    - Tests: 4/8/16 teams single elim, 8 teams double elim, bye scenarios, advancement logic

- [x] [next] Knockout bracket UI
    Acceptance:
    - apps/web/src/app/(admin)/tournaments/[id]/bracket/page.tsx
    - KnockoutBracket component (SVG/Canvas), click match to enter score
    - MatchCard component showing teams, scores, status
    - TypeScript compiles, lint passes

- [x] [express] League format: POST /tournaments/:id/generate-league (round-robin)
    Acceptance:
    - All-play-all schedule (single round-robin)
    - Creates Match records for all pairings
    - Standings: Win=3, Draw=1, Loss=0; Tie-breakers: Points → Round Diff → Head-to-Head
    - PATCH /matches/:id/score updates standings real-time
    - Tests: 4/6/8 teams, tie-breaker scenarios, standings calculation

- [x] [next] League standings + schedule UI
    Acceptance:
    - apps/web/src/app/admin/tournaments/[id]/league/page.tsx with StandingsTable + ScheduleGrid
    - StandingsTable: sortable P, W, D, L, RD, Pts
    - ScheduleGrid: match schedule by round
    - TypeScript compiles, lint passes

- [x] [express] VCT Hybrid: POST /tournaments/:id/generate-vct (groups → double elim playoff)
    Acceptance:
    - Validates team count multiple of 4 (4,8,12,16,20,24,28,32)
    - Groups of 4, GSL format (winners match + losers match + decider)
    - Top 2 advance to seeded double elim playoff
    - Cross-group 1st vs 2nd matching
    - ActivityLog entries
    - Tests: 8 teams (2 groups), 16 teams (4 groups), advancement logic

- [x] [next] VCT Hybrid UI
    Acceptance:
    - apps/web/src/app/(admin)/tournaments/[id]/vct/page.tsx
    - GroupStage component (tabs per group)
    - PlayoffBracket component
    - TypeScript compiles, lint passes

- [x] [express] Match management: GET /matches/:id, PATCH /matches/:id/score, PATCH /matches/:id/status
    Acceptance:
    - Match detail with teams, players, selected_maps, veto_log
    - Score entry: team_a_score, team_b_score (0-13 BO1, map scores BO3/BO5)
    - On submit: sets winner_id, status=COMPLETED, triggers bracket advancement or standings update
    - ActivityLog entries
    - Tests: score entry, winner determination, bracket advancement, standings update

- [x] [next] Match detail + score entry page
    Acceptance:
    - apps/web/src/app/(admin)/matches/[id]/page.tsx
    - ScoreEntryForm with map scores for BO3/BO5
    - Shows veto_log, player roster
    - TypeScript compiles, lint passes

- [x] [express] ActivityLog model + logging wrapper
    Acceptance:
    - ActivityLog model already in schema (task 1.2) - verify
    - apps/api/src/modules/activity/activity.service.ts with logAction(userId, action, entityType, entityId, metadata)
    - Wrapped in all admin endpoints
    - GET /activity with pagination, filter by user/action/entity/date
    - Tests: log creation, query filters

- [x] [next] Admin activity log page
    Acceptance:
    - apps/web/src/app/(admin)/activity/page.tsx
    - ActivityLog component with filters
    - TypeScript compiles, lint passes

## Phase 2 — Map Veto, OCR & Leaderboards

- [x] [express] Socket.io server + auth middleware + veto room namespace
    Acceptance:
    - Socket.io initialized in Express with CORS for web origin
    - Handshake auth verifies JWT from handshake.auth.token, attaches user
    - Veto room namespace: /veto/:matchId, only captains + admins can join
    - Base veto state machine: WAITING → RPS → BAN_PICK → COMPLETED
    - Frontend socket client with auto-reconnect, auth token refresh
    - Tests: connection auth, room join/leave permissions

- [x] [express] Veto Method 1: Rock-Paper-Scissors (RPS)
    Acceptance:
    - RPS handler: both captains submit simultaneously, winner chooses pick/ban first OR starting side
    - Tie = redo
    - 10s countdown per round
    - Events: rps-submit, rps-result, rps-winner
    - Tests: win/lose/tie scenarios, timeout handling

- [x] [next] RPS UI component
    Acceptance:
    - apps/web/src/components/veto/RPSGame.tsx
    - Animated selection, 10s countdown, result reveal
    - TypeScript compiles, lint passes

- [x] [express] Veto Method 2: VCT Ban/Pick (BO1/BO3/BO5)
    Acceptance:
    - Map pool: Ascent, Bind, Haven, Icebox, Lotus, Pearl, Sunset, Abyss
    - BO1: A bans 1, B bans 1, A bans 1, B bans 1, A picks 1
    - BO3: A bans 1, B bans 1, A picks 1, B picks 1, A bans 1, B bans 1, A picks 1 (decider)
    - BO5: extended VCT sequence
    - 30s turn timer, auto-skip on timeout
    - veto_log recorded in Match (JSON array: team, action, map, timestamp)
    - Events: ban-pick-action, ban-pick-state, ban-pick-timer
    - Tests: BO1/BO3/BO5 sequences, timer, veto_log structure

- [x] [next] VCT Ban/Pick UI
    Acceptance:
    - apps/web/src/components/veto/BanPickGame.tsx
    - MapCard component with ban/pick indicators
    - Turn indicator, countdown timer
    - TypeScript compiles, lint passes

- [x] [express] Veto Method 3: Randomizer (animated roulette)
    Acceptance:
    - Shuffles map pool, picks N unique maps for format
    - Events: randomizer-spin, randomizer-result
    - Tests: no duplicates, correct map count per format

- [x] [next] Randomizer UI
    Acceptance:
    - apps/web/src/components/veto/RandomizerWheel.tsx
    - CSS/Canvas animation (3s spin), lands on selected maps
    - Confirm button to commit
    - TypeScript compiles, lint passes

- [x] [express] Veto method selection + integration
    Acceptance:
    - Match.veto_method field (RPS|BAN_PICK|RANDOMIZER)
    - Captain chooses method when joining veto room
    - Routes to appropriate handler
    - On veto complete: updates Match.selected_maps, status=LIVE
    - Tests: full flow for each method

- [x] [next] Veto page with method selector
    Acceptance:
    - apps/web/src/app/(admin)/matches/[id]/veto/page.tsx
    - VetoMethodSelector component
    - Dynamic component for chosen method
    - TypeScript compiles, lint passes

- [x] [python] OCR Worker: image preprocessing & region cropping
    Acceptance:
    - services/ocr-worker/processor.py resize_to_canonical(image) → 1920x1080
    - Fixed bounding boxes for 1920x1080: team scores + 10 player rows (IGN, ACS, K, D, A, FB)
    - preprocess_region: grayscale → adaptive threshold → invert if needed
    - Unit tests with fixture scoreboard images

- [x] [python] OCR Worker: RapidOCR integration & text extraction
    Acceptance:
    - RapidOCR engine initialized (onnxruntime, CPU)
    - extract_text(region) → [{text, confidence, bbox}]
    - Parse team scores (regex 0-13), player rows (split columns by position)
    - Unit tests with known crops

- [x] [python] OCR Worker: fuzzy IGN matching & player mapping
    Acceptance:
    - services/ocr-worker/matcher.py fuzzy_match(extracted_ign, expected_igns) — Levenshtein distance < 3
    - Handles ambiguous matches (flag for review)
    - Maps stats to user_id, validates ranges (ACS 0-500, K/D/A 0-50, FB 0-10)
    - Overall confidence = avg(IGN match conf + OCR conf)
    - Tests: exact matches, typos, similar names

- [x] [python] OCR Worker: FastAPI endpoint POST /api/ocr/parse-scoreboard
    Acceptance:
    - Pydantic schemas: ParseRequest, PlayerStatResult, ParseResponse
    - multipart file + expected_igns JSON
    - Pipeline: resize → crop → preprocess → OCR → fuzzy match → validate → response
    - Returns {team_a_score, team_b_score, players:[...], overall_confidence, warnings[]}
    - Error handling: corrupt image, wrong aspect ratio, no players detected
    - Tests: end-to-end with fixture images

- [x] [express] OCR proxy: POST /matches/:id/ocr/parse, POST /matches/:id/ocr/commit
    Acceptance:
    - Proxy calls Python worker, returns editable preview
    - Commit validates all fields, creates PlayerMatchStat records, updates Match scores
    - Tests: parse returns preview, commit persists stats

- [x] [next] OCR verification UI (human-in-the-loop)
    Acceptance:
    - apps/web/src/app/(admin)/matches/[id]/ocr/page.tsx
    - OCRVerificationTable: editable rows (IGN dropdown from match players, ACS, K, D, A, FB)
    - Low-confidence cells highlighted (red), confidence per field shown
    - Re-parse button
    - TypeScript compiles, lint passes

- [x] [express] Leaderboard calculations: KDA, MVP_Score, tournament aggregations
    Acceptance:
    - KDA = (Kills + Assists) / max(1, Deaths)
    - MVP_Score = (ACS*0.4) + (Kills*2) + (Assists*1) - (Deaths*1.5) + (FirstBloods*2)
    - Per-player aggregates: sum ACS/K/D/A/FB, avg KDA, max MVP_Score
    - Categories: Top Fraggers, Highest KDA (min 3 maps), Most First Bloods, Tournament MVP
    - GET /tournaments/:id/leaderboard
    - Tests: formula correctness, aggregation, edge cases (0 deaths)

- [x] [next] Leaderboard page
    Acceptance:
    - apps/web/src/app/tournaments/[id]/leaderboard/page.tsx
    - LeaderboardTable: tabbed tables per category
    - MVPCard: highlight with agent icon
    - TypeScript compiles, lint passes

- [x] [express] Player match history + agent stats
    Acceptance:
    - GET /players/:id/stats, GET /players/:id/matches
    - Career stats across tournaments
    - Per-agent breakdown: maps played, win rate, avg ACS, KDA
    - Match history table: date, tournament, team, agent, ACS, K/D/A, result
    - Tests: aggregation, per-agent breakdown

- [x] [next] Player profile page
    Acceptance:
    - apps/web/src/app/players/[id]/page.tsx
    - PlayerMatchHistory + AgentPerformance components
    - Public view for community

## Phase 3 — Audit hardening

- [x] [contract] Production build for web and API containers
    Acceptance:
    - Web image runs a production Next.js build before `next start`
    - API image generates Prisma Client after the schema is available, builds TypeScript, and starts the compiled server
    - `docker compose build web api` succeeds from a clean checkout
    - Add or update focused checks/documentation without weakening existing verification

- [x] [python] OCR container startup and database migrations
    Acceptance:
    - OCR container starts the FastAPI app using its actual module path
    - API startup does not race database schema creation; migrations are applied on a fresh database
    - A clean Compose startup reaches healthy API and OCR endpoints
    - Preserve existing local development workflow and document required commands

- [ ] [contract] Browser-reachable API URL in Docker
    Acceptance:
    - Browser-side requests never use the Compose-only hostname `api`
    - Configure a browser-reachable public API URL at web image build time; default to `http://localhost:4000` for local Compose
    - Do not add a reverse-proxy service for this task
    - Verify the API client uses the configured URL and document how deployments set their public API URL

- [ ] [contract] Remove unsafe Compose defaults and unnecessary published ports
    Acceptance:
    - PostgreSQL and JWT secrets cannot silently use known production defaults
    - `.env.example` documents required variables with non-secret examples
    - Internal database/OCR ports are not exposed to the host unless explicitly needed for local development
    - Compose reports missing required secrets clearly

- [ ] [express] Persist solo and duo tournament registrations
    Acceptance:
    - Add a new reversible Prisma migration and persisted registration model
    - Registration uses the authenticated account and its stored rank, not untrusted Riot ID-derived data
    - Registration status can be read after a fresh request and duplicate registration is rejected
    - Cover solo, duo, closed tournament, invalid account, and duplicate cases with tests

- [ ] [express] Keep balanced roster starters and substitutes correct
    Acceptance:
    - A balanced five-player team has five starters, not one starter and four substitutes
    - Only explicitly registered reserve players are marked substitutes
    - No valid registrant or duo is silently dropped during assignment
    - Add regression tests for starter/substitute flags and complete player assignment

- [ ] [express] Validate party rosters atomically
    Acceptance:
    - Validate every Riot ID/account before creating a team
    - Reject a player already registered for the same tournament
    - Create the team and members in one database transaction
    - Add tests for missing accounts, duplicate tournament registration, rollback, and success

- [ ] [express] Enforce valid match status transitions
    Acceptance:
    - Validate status values at runtime
    - Reject skipped, backward, and repeated transitions
    - A match cannot become COMPLETED without a valid result and winner
    - Add tests for valid progression and each rejected transition

- [ ] [express] Enforce valid tournament status transitions
    Acceptance:
    - Validate status values at runtime
    - Allow only OPEN → ONGOING → COMPLETED, one step at a time
    - Validate completion prerequisites before updating the tournament
    - Add tests for invalid enum, skipped/backward transitions, and valid progression

- [ ] [contract] Store OCR statistics per map
    Acceptance:
    - Add a new reversible schema migration for distinct map results within a match
    - OCR commits persist each map's result and player statistics without overwriting other maps in the series
    - Preserve map identity and uniqueness for retries
    - Add tests for multi-map persistence, duplicate commit behavior, and migration constraints

- [ ] [express] Aggregate leaderboard and player stats per map
    Acceptance:
    - Leaderboard and player profile aggregates count actual maps, not one record per series
    - Minimum-map filters use the number of stored map results
    - Update API response types/documentation when the contract changes
    - Add tests for BO1 and multi-map series aggregates

- [ ] [express] Correct double round-robin generation and retries
    Acceptance:
    - Double round-robin schedules each pairing twice with home/away reversed
    - Odd and even team counts produce the expected number of matches
    - Repeated generation is rejected or idempotent and never duplicates fixtures
    - Add regression tests for both formats and repeat requests

- [ ] [express] Calculate head-to-head tie-breaks within tied groups
    Acceptance:
    - Head-to-head points are calculated only from matches among teams tied on prior criteria
    - Teams with different points are not included in one another's head-to-head group
    - Add deterministic tests for a two-team tie and a multi-team tie

- [ ] [express] Support partial profile updates
    Acceptance:
    - PATCH checks uniqueness only for fields present in the request
    - Username-only and email-only updates succeed when valid
    - Conflicts return the established client error shape and do not modify the profile
    - Add tests for single-field updates, conflicts, and empty input

- [ ] [express] Route double-elimination losers through the lower bracket
    Acceptance:
    - Match results advance winners and route losers to the correct lower-bracket slot
    - Grand final and bracket reset behavior is defined and consistent
    - Add end-to-end progression tests that resolve every match in an 8-team bracket
    - Keep single-elimination and bye progression covered

- [ ] [next] Add public tournament schedule, bracket, and results views
    Acceptance:
    - Players can view public bracket and league schedule/standings without admin access
    - Tournament discovery includes OPEN, ONGOING, and COMPLETED tournaments
    - Public pages provide loading, empty, and error states and link to results/leaderboard
    - Add focused route/component tests and verify mobile layout

- [ ] [next] Wait for auth restoration before admin redirects
    Acceptance:
    - Admin pages show a loading state while session restoration is in progress
    - A valid admin session is not redirected during refresh
    - Unauthenticated users and non-admin users still receive the correct redirect/denial
    - Add regression tests for loading, admin, and non-admin states

- [ ] [express] Stop returning JWTs in authentication response bodies
    Acceptance:
    - Login/register set HttpOnly cookies and return only the public user payload
    - Frontend response types and consumers no longer expect access/refresh tokens in JSON
    - Add tests that assert cookies are set and response bodies contain no tokens

- [ ] [express] Rate-limit authentication endpoints
    Acceptance:
    - Login and registration have an abuse-resistant rate limit using existing project conventions/dependencies
    - Rate-limit responses use the established API error shape
    - Add tests for requests below and above the limit
    - Do not log credentials, tokens, or personal data
    - TypeScript compiles, lint passes