# Valorant Tournament Manager Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a complete web-based Valorant tournament management platform for a private community with dual-mode registration, auto-balancing, flexible tournament formats, real-time map veto, and OCR scoreboard parsing.

**Architecture:** Monorepo with three services — Next.js frontend (apps/web), Express + Socket.io API (apps/api), Python FastAPI OCR worker (services/ocr-worker). PostgreSQL database with Prisma ORM. JWT authentication with role-based access (ADMIN, PLAYER). All services orchestrated via docker-compose.

**Tech Stack:** Node.js 20+, TypeScript, Next.js 14 (App Router), Express.js, Socket.io, PostgreSQL 15, Prisma, Zod, Tailwind CSS, Lucide Icons, Python 3.10+, FastAPI, Uvicorn, OpenCV, RapidOCR, Pillow, Pydantic.

**Spec:** Project specification in initial conversation (this plan implements that spec).

---

## Global Constraints

- Web-only (responsive desktop + mobile), no native mobile apps
- Single-tenant private community tournament platform
- Self-reported ranks only (no Riot API integration)
- Mandatory human review for all OCR uploads
- Arbitrary team counts with bye handling; odd team counts → auto-league format
- Multiple admins require activity logging and granular permissions
- Phase 1: Auth, Registration, Auto-balancer, Tournament formats (Knockout/League/VCT Hybrid)
- Phase 2: Map Veto (RPS + VCT + Randomizer), OCR Worker, Leaderboard/MVP
- Fixed powers of 2 bracket sizes: 4, 8, 16, 32 (bye logic for non-powers-of-2)
- Rank weights: Iron 1=1 through Radiant=25

---

## Review Focus

| Input / Condition | Expected Behavior |
|-------------------|-------------------|
| Concurrent admin actions on same match | Optimistic locking or last-write-wins with audit trail |
| OCR misreads player IGN | Fuzzy matching suggests candidates; admin confirms before commit |
| Team captain disconnects during veto | 30s reconnect window, then auto-forfeit or admin intervention |
| Odd team count in knockout | Auto-switch to league format with round-robin scheduling |
| Duplicate Riot ID registration | Reject at registration with clear error; allow update if same user |
| Tournament state transitions | Enforce valid transitions: OPEN → ONGOING → COMPLETED (no backward) |

---

## Phase 1: Core Tournament Engine

### Task 1.1: Monorepo Setup & Docker Compose

**Files:**
- Create: `docker-compose.yml`
- Create: `apps/web/package.json`
- Create: `apps/api/package.json`
- Create: `services/ocr-worker/requirements.txt`
- Create: `.env.example`
- Create: `README.md`

**Interfaces:**
- Consumes: none
- Produces: Running PostgreSQL, network configuration for all services

- [ ] **Step 1: Write docker-compose.yml with postgres, api, web, ocr-worker services**
- [ ] **Step 2: Create package.json for web (Next.js, Tailwind, Socket.io-client, Prisma client)**
- [ ] **Step 3: Create package.json for api (Express, Socket.io, Prisma, Zod, JWT, bcrypt)**
- [ ] **Step 4: Create requirements.txt for ocr-worker (FastAPI, Uvicorn, OpenCV, RapidOCR, Pillow, Pydantic)**
- [ ] **Step 5: Create .env.example with DATABASE_URL, JWT_SECRET, OCR_SERVICE_URL, PORT variables**
- [ ] **Step 6: Verify all services start with `docker-compose up -d`**

---

### Task 1.2: Database Schema & Prisma Setup

**Files:**
- Create: `apps/api/prisma/schema.prisma`
- Create: `apps/api/src/lib/prisma.ts`
- Modify: `apps/api/package.json` (add prisma generate/postinstall)

**Interfaces:**
- Consumes: docker-compose PostgreSQL
- Produces: Typed Prisma client, database tables matching spec

- [ ] **Step 1: Write Prisma schema with all 6 tables (users, tournaments, teams, team_members, matches, player_match_stats) + enums**
- [ ] **Step 2: Add indexes on tournament_id, user_id, status fields for query performance**
- [ ] **Step 3: Run `npx prisma generate` and `npx prisma migrate dev --name init`**
- [ ] **Step 4: Create Prisma singleton client in `lib/prisma.ts`**

---

### Task 1.3: Authentication System

**Files:**
- Create: `apps/api/src/modules/auth/auth.controller.ts`
- Create: `apps/api/src/modules/auth/auth.service.ts`
- Create: `apps/api/src/modules/auth/auth.routes.ts`
- Create: `apps/api/src/modules/auth/dto/register.dto.ts`
- Create: `apps/api/src/modules/auth/dto/login.dto.ts`
- Create: `apps/api/src/middleware/auth.middleware.ts`
- Create: `apps/api/src/middleware/role.middleware.ts`
- Create: `apps/web/src/lib/api.ts` (API client with auth)
- Create: `apps/web/src/app/(auth)/login/page.tsx`
- Create: `apps/web/src/app/(auth)/register/page.tsx`
- Create: `apps/web/src/context/AuthContext.tsx`

**Interfaces:**
- Consumes: Prisma User model, JWT_SECRET
- Produces: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, JWT tokens, `AuthContext` for frontend

- [ ] **Step 1: Write Zod schemas for register (username, email, password, riot_id, current_rank) and login (email, password)**
- [ ] **Step 2: Implement bcrypt password hashing, JWT sign/verify (access 15m, refresh 7d)**
- [ ] **Step 3: Implement register endpoint — hash password, create user with PLAYER role, rank_weight from rank enum**
- [ ] **Step 4: Implement login endpoint — verify password, return access + refresh tokens**
- [ ] **Step 5: Implement auth middleware — verify JWT, attach user to request**
- [ ] **Step 6: Implement role middleware — check user.role === 'ADMIN'**
- [ ] **Step 7: Build login/register pages with form validation (React Hook Form + Zod)**
- [ ] **Step 8: Create AuthContext — persist tokens in httpOnly cookies, auto-refresh, logout**

---

### Task 1.4: User Profile & Rank Management

**Files:**
- Create: `apps/api/src/modules/users/users.controller.ts`
- Create: `apps/api/src/modules/users/users.service.ts`
- Create: `apps/api/src/modules/users/users.routes.ts`
- Create: `apps/api/src/modules/users/dto/update-profile.dto.ts`
- Create: `apps/web/src/app/(dashboard)/profile/page.tsx`
- Create: `apps/web/src/components/profile/RankSelector.tsx`

**Interfaces:**
- Consumes: AuthContext, Prisma User model
- Produces: `GET /users/me`, `PATCH /users/me`, `PATCH /users/me/rank`

- [ ] **Step 1: Implement GET /users/me — return user profile with rank_weight**
- [ ] **Step 2: Implement PATCH /users/me — update username, email, riot_id (unique check)**
- [ ] **Step 3: Implement PATCH /users/me/rank — update current_rank + rank_weight (enum validation)**
- [ ] **Step 4: Build profile page with editable fields and RankSelector dropdown (Iron 1 → Radiant)**
- [ ] **Step 5: Add rank_weight display (1-25) next to rank for transparency**

---

### Task 1.5: Tournament CRUD (Admin)

**Files:**
- Create: `apps/api/src/modules/tournaments/tournaments.controller.ts`
- Create: `apps/api/src/modules/tournaments/tournaments.service.ts`
- Create: `apps/api/src/modules/tournaments/tournaments.routes.ts`
- Create: `apps/api/src/modules/tournaments/dto/create-tournament.dto.ts`
- Create: `apps/api/src/modules/tournaments/dto/update-tournament.dto.ts`
- Create: `apps/web/src/app/(admin)/tournaments/page.tsx`
- Create: `apps/web/src/app/(admin)/tournaments/new/page.tsx`
- Create: `apps/web/src/app/(admin)/tournaments/[id]/edit/page.tsx`
- Create: `apps/web/src/components/tournaments/TournamentForm.tsx`

**Interfaces:**
- Consumes: Auth (ADMIN), Prisma Tournament model
- Produces: `POST /tournaments`, `GET /tournaments`, `GET /tournaments/:id`, `PATCH /tournaments/:id`, `PATCH /tournaments/:id/status`

- [ ] **Step 1: Write Zod schema for create — title, description, format (enum), registration_mode (enum), rules_json (optional)**
- [ ] **Step 2: Implement tournament CRUD endpoints with admin role guard**
- [ ] **Step 3: Implement status transition validation (OPEN → ONGOING → COMPLETED only forward)**
- [ ] **Step 4: Build admin tournament list page with status badges**
- [ ] **Step 5: Build tournament form with format selector (Knockout Single/Double, League, VCT Hybrid) and registration mode (Party Only, Solo/Duo Balanced, Hybrid)**

---

### Task 1.6: Public Tournament Listing & Registration (Player)

**Files:**
- Create: `apps/api/src/modules/registration/registration.controller.ts`
- Create: `apps/api/src/modules/registration/registration.service.ts`
- Create: `apps/api/src/modules/registration/registration.routes.ts`
- Create: `apps/api/src/modules/registration/dto/party-register.dto.ts`
- Create: `apps/api/src/modules/registration/dto/solo-register.dto.ts`
- Create: `apps/web/src/app/tournaments/page.tsx`
- Create: `apps/web/src/app/tournaments/[id]/page.tsx`
- Create: `apps/web/src/app/tournaments/[id]/register/party/page.tsx`
- Create: `apps/web/src/app/tournaments/[id]/register/solo/page.tsx`
- Create: `apps/web/src/components/registration/PartyRegistrationForm.tsx`
- Create: `apps/web/src/components/registration/SoloRegistrationForm.tsx`

**Interfaces:**
- Consumes: Auth (PLAYER), Tournament (status=OPEN), Prisma Team/TeamMember models
- Produces: `POST /tournaments/:id/register/party`, `POST /tournaments/:id/register/solo`, `GET /tournaments/:id/registration-status`

- [ ] **Step 1: Write Zod schemas — Party: captain_id, member_riot_ids[5], sub_riot_ids[0-2]; Solo: riot_id, duo_partner_riot_id (optional)**
- [ ] **Step 2: Implement party registration — validate all Riot IDs exist as users, create team + members, captain = requester**
- [ ] **Step 3: Implement solo/duo registration — create pending registrant records, link to tournament**
- [ ] **Step 4: Build public tournament list (filter status=OPEN) and detail page**
- [ ] **Step 5: Build party registration form — captain enters 5 main + up to 2 sub Riot IDs with autocomplete from user base**
- [ ] **Step 6: Build solo/duo registration form — player enters own Riot ID, optional duo partner Riot ID**

---

### Task 1.7: Auto-Balancer Algorithm (Solo/Duo → Teams)

**Files:**
- Create: `apps/api/src/modules/balancer/balancer.service.ts`
- Create: `apps/api/src/modules/balancer/balancer.routes.ts`
- Create: `apps/api/src/modules/balancer/dto/balance.dto.ts`
- Create: `tests/balancer/balancer.test.ts`
- Create: `apps/web/src/app/(admin)/tournaments/[id]/balance/page.tsx`

**Interfaces:**
- Consumes: Tournament solo/duo registrants with rank_weight, Prisma Team/TeamMember
- Produces: `POST /tournaments/:id/balance` — creates balanced teams, returns team assignments

- [ ] **Step 1: Write greedy snake-draft algorithm:**
  - Sort all registrants by rank_weight descending
  - Create empty teams array
  - For each registrant in order: assign to team with lowest current total rank_weight
  - For duos: assign both to same team (treat as combined weight)
  - Target: minimize standard deviation of team total weights
- [ ] **Step 2: Add validation — minimum 5 registrants, max teams = floor(registrants/5)**
- [ ] **Step 3: Implement POST /tournaments/:id/balance — admin only, runs balancer, creates Team + TeamMember records**
- [ ] **Step 4: Write unit tests for balancer — 10 players (2 teams), 15 players (3 teams), duos, edge cases**
- [ ] **Step 5: Build admin balance page — show registrants list, "Run Balancer" button, preview teams with avg rank weight**

---

### Task 1.8: Tournament Format Engine — Knockout (Single & Double Elimination)

**Files:**
- Create: `apps/api/src/modules/bracket/bracket.service.ts`
- Create: `apps/api/src/modules/bracket/bracket.routes.ts`
- Create: `apps/api/src/modules/bracket/dto/generate-bracket.dto.ts`
- Create: `tests/bracket/knockout.test.ts`
- Create: `apps/web/src/app/(admin)/tournaments/[id]/bracket/page.tsx`
- Create: `apps/web/src/components/bracket/KnockoutBracket.tsx`
- Create: `apps/web/src/components/bracket/MatchCard.tsx`

**Interfaces:**
- Consumes: Tournament (format=KNOCKOUT_SINGLE or KNOCKOUT_DOUBLE), Teams, Prisma Match model
- Produces: `POST /tournaments/:id/generate-bracket`, `GET /tournaments/:id/bracket`, `PATCH /matches/:id/score`

- [ ] **Step 1: Implement bracket generation for powers of 2 (4, 8, 16, 32) — standard seeded bracket**
- [ ] **Step 2: Implement bye handling for non-powers-of-2 — top seeds get byes in round 1**
- [ ] **Step 3: Single elimination — generate Match records with round_number, match_order, team_a_id, team_b_id**
- [ ] **Step 4: Double elimination — generate upper + lower bracket matches, track winner/loser progression**
- [ ] **Step 5: Implement PATCH /matches/:id/score — admin enters scores, auto-advance winner, create next round matches**
- [ ] **Step 6: Write tests — 4/8/16 teams single elim, 8 teams double elim, bye scenarios**
- [ ] **Step 7: Build admin bracket visualization — interactive SVG/Canvas bracket, click match to enter score**

---

### Task 1.9: Tournament Format Engine — League (Round Robin)

**Files:**
- Create: `apps/api/src/modules/league/league.service.ts`
- Create: `apps/api/src/modules/league/league.routes.ts`
- Create: `tests/league/round-robin.test.ts`
- Create: `apps/web/src/app/(admin)/tournaments/[id]/league/page.tsx`
- Create: `apps/web/src/components/league/StandingsTable.tsx`
- Create: `apps/web/src/components/league/ScheduleGrid.tsx`

**Interfaces:**
- Consumes: Tournament (format=LEAGUE), Teams, Prisma Match model
- Produces: `POST /tournaments/:id/generate-league`, `GET /tournaments/:id/standings`

- [ ] **Step 1: Implement round-robin schedule generation — all teams play each other once (or twice for double round-robin)**
- [ ] **Step 2: Create Match records for all pairings with round_number = week, match_order = sequence**
- [ ] **Step 3: Implement standings calculation:**
  - Win = 3 pts, Draw = 1 pt, Loss = 0 pts
  - Tie-breakers: 1) Points, 2) Round Differential (rounds_won - rounds_lost), 3) Head-to-Head
- [ ] **Step 4: Implement PATCH /matches/:id/score for league — update standings in real-time**
- [ ] **Step 5: Write tests — 4/6/8 teams, tie-breaker scenarios**
- [ ] **Step 6: Build standings table with sortable columns (P, W, D, L, RD, Pts) and schedule grid**

---

### Task 1.10: Tournament Format Engine — VCT Hybrid (Groups → Double Elim Playoff)

**Files:**
- Create: `apps/api/src/modules/vct/vct.service.ts`
- Create: `apps/api/src/modules/vct/vct.routes.ts`
- Create: `tests/vct/hybrid.test.ts`
- Create: `apps/web/src/app/(admin)/tournaments/[id]/vct/page.tsx`
- Create: `apps/web/src/components/vct/GroupStage.tsx`
- Create: `apps/web/src/components/vct/PlayoffBracket.tsx`

**Interfaces:**
- Consumes: Tournament (format=VCT_HYBRID), Teams (multiple of 4), Prisma Match model
- Produces: `POST /tournaments/:id/generate-vct`, `GET /tournaments/:id/vct-groups`, `GET /tournaments/:id/vct-playoff`

- [ ] **Step 1: Validate team count is multiple of 4 (4, 8, 12, 16, 20, 24, 28, 32)**
- [ ] **Step 2: Group stage — create groups of 4, generate round-robin matches within each group (GSL or full RR)**
- [ ] **Step 3: Group standings — same tie-breakers as league, top 2 advance**
- [ ] **Step 4: Playoff bracket — seeded double elimination with 1st place vs 2nd place cross-group matching**
- [ ] **Step 5: Implement status transitions — group matches → group complete → playoff bracket generated**
- [ ] **Step 6: Write tests — 8 teams (2 groups), 16 teams (4 groups), advancement logic**
- [ ] **Step 7: Build group stage UI (tabs per group) and playoff bracket visualization**

---

### Task 1.11: Match Management & Score Entry (Shared)

**Files:**
- Create: `apps/api/src/modules/matches/matches.controller.ts`
- Create: `apps/api/src/modules/matches/matches.service.ts`
- Create: `apps/api/src/modules/matches/matches.routes.ts`
- Create: `apps/api/src/modules/matches/dto/update-score.dto.ts`
- Create: `apps/web/src/app/(admin)/matches/[id]/page.tsx`
- Create: `apps/web/src/components/matches/ScoreEntryForm.tsx`

**Interfaces:**
- Consumes: Match record, Prisma PlayerMatchStat (for later OCR integration)
- Produces: `GET /matches/:id`, `PATCH /matches/:id/score`, `PATCH /matches/:id/status`

- [ ] **Step 1: Implement match detail endpoint — returns match with teams, players, selected_maps, veto_log**
- [ ] **Step 2: Implement score entry — team_a_score, team_b_score (0-13 for BO1, map scores for BO3/BO5)**
- [ ] **Step 3: On score submit — set winner_id, status=COMPLETED, trigger bracket advancement (knockout) or standings update (league)**
- [ ] **Step 4: Build match detail page — score entry form, map veto log display, player roster**

---

### Task 1.12: Activity Logging (Multi-Admin Audit Trail)

**Files:**
- Create: `apps/api/prisma/schema.prisma` (add ActivityLog model)
- Create: `apps/api/src/modules/activity/activity.service.ts`
- Create: `apps/api/src/modules/activity/activity.routes.ts`
- Create: `apps/web/src/app/(admin)/activity/page.tsx`
- Create: `apps/web/src/components/activity/ActivityLog.tsx`

**Interfaces:**
- Consumes: All admin actions
- Produces: `GET /activity` (paginated), automatic log entries

- [ ] **Step 1: Add ActivityLog model to Prisma — id, user_id, action, entity_type, entity_id, metadata_json, created_at**
- [ ] **Step 2: Create activity.service.logAction(userId, action, entityType, entityId, metadata)**
- [ ] **Step 3: Wrap all admin endpoints (tournament CRUD, bracket gen, score entry, balance) with activity logging**
- [ ] **Step 4: Build admin activity log page — filter by user, action, entity, date range**

---

## Phase 2: Map Veto, OCR & Leaderboards

### Task 2.1: Socket.io Infrastructure & Match Veto Room

**Files:**
- Create: `apps/api/src/socket/socket.server.ts`
- Create: `apps/api/src/socket/handlers/veto.handler.ts`
- Create: `apps/api/src/socket/middleware/auth.socket.ts`
- Create: `apps/web/src/lib/socket.ts`
- Create: `apps/web/src/hooks/useVetoRoom.ts`

**Interfaces:**
- Consumes: JWT token (handshake auth), Match record
- Produces: Socket.io server, `join-veto-room`, `leave-veto-room`, `veto-action`, `veto-state` events

- [ ] **Step 1: Initialize Socket.io server in Express app with CORS for web origin**
- [ ] **Step 2: Implement socket auth middleware — verify JWT from handshake.auth.token, attach user**
- [ ] **Step 3: Implement veto room namespace — `/veto/:matchId`, only captains + admins can join**
- [ ] **Step 4: Create base veto state machine — WAITING → RPS → BAN_PICK → COMPLETED**
- [ ] **Step 5: Build frontend socket client with auto-reconnect, auth token refresh**

---

### Task 2.2: Map Veto — Method 1: Rock-Paper-Scissors (Suit)

**Files:**
- Create: `apps/api/src/socket/handlers/rps.handler.ts`
- Create: `apps/web/src/components/veto/RPSGame.tsx`

**Interfaces:**
- Consumes: Veto room state, two captain sockets
- Produces: `rps-submit`, `rps-result`, `rps-winner` events

- [ ] **Step 1: Implement RPS logic — both captains submit simultaneously (rock/paper/scissors)**
- [ ] **Step 2: Determine winner — standard rules, tie = redo**
- [ ] **Step 3: Winner chooses: pick/ban first OR starting side (Attack/Defense)**
- [ ] **Step 4: Build RPS UI — animated selection, 10s countdown, result reveal**

---

### Task 2.3: Map Veto — Method 2: VCT Ban/Pick (BO1/BO3/BO5)

**Files:**
- Create: `apps/api/src/socket/handlers/banpick.handler.ts`
- Create: `apps/api/src/lib/map-pool.ts` (active Valorant map pool)
- Create: `apps/web/src/components/veto/BanPickGame.tsx`
- Create: `apps/web/src/components/veto/MapCard.tsx`

**Interfaces:**
- Consumes: Match format (BO1/BO3/BO5), current map pool, veto room state
- Produces: `ban-pick-action`, `ban-pick-state`, `ban-pick-timer` events

- [ ] **Step 1: Define map pool constant — current competitive maps (Ascent, Bind, Haven, Icebox, Lotus, Pearl, Sunset, Abyss)**
- [ ] **Step 2: Implement BO1 flow: Team A bans 1, Team B bans 1, Team A bans 1, Team B bans 1, Team A picks 1 (remaining)**
- [ ] **Step 3: Implement BO3 flow: Team A bans 1, Team B bans 1, Team A picks 1, Team B picks 1, Team A bans 1, Team B bans 1, Team A picks 1 (decider)**
- [ ] **Step 4: Implement BO5 flow: Extended ban/pick sequence per VCT rules**
- [ ] **Step 5: Add 30-second turn timer — auto-skip or admin intervention on timeout**
- [ ] **Step 6: Track veto_log in Match record — JSON array of {team, action, map, timestamp}**
- [ ] **Step 7: Build interactive ban/pick UI — map grid with ban/pick indicators, turn indicator, countdown timer**

---

### Task 2.4: Map Veto — Method 3: Randomizer (Animated Roulette)

**Files:**
- Create: `apps/api/src/socket/handlers/randomizer.handler.ts`
- Create: `apps/web/src/components/veto/RandomizerWheel.tsx`

**Interfaces:**
- Consumes: Match format, map pool
- Produces: `randomizer-spin`, `randomizer-result` events

- [ ] **Step 1: Implement random selection — shuffle map pool, pick N maps for format**
- [ ] **Step 2: For BO3/BO5 — ensure no duplicate maps**
- [ ] **Step 3: Build animated roulette wheel — CSS/Canvas animation, 3s spin, lands on selected maps**
- [ ] **Step 4: Display selected maps with "Confirm" button to commit to match**

---

### Task 2.5: Veto Method Selection & Integration

**Files:**
- Modify: `apps/api/src/socket/handlers/veto.handler.ts`
- Modify: `apps/web/src/app/(admin)/matches/[id]/veto/page.tsx`
- Create: `apps/web/src/components/veto/VetoMethodSelector.tsx`

**Interfaces:**
- Consumes: Match record, captain preferences
- Produces: Complete veto flow with method selection

- [ ] **Step 1: Add veto_method field to Match (RPS, BAN_PICK, RANDOMIZER)**
- [ ] **Step 2: Captain chooses method when joining veto room (or admin pre-sets)**
- [ ] **Step 3: Route to appropriate handler based on method**
- [ ] **Step 4: On veto complete — update Match.selected_maps, status=LIVE, notify both teams**
- [ ] **Step 5: Build veto page — method selector, then dynamic component for chosen method**

---

### Task 2.6: OCR Worker — Image Preprocessing & Region Cropping

**Files:**
- Create: `services/ocr-worker/processor.py`
- Create: `services/ocr-worker/main.py`
- Create: `services/ocr-worker/schemas.py`
- Create: `tests/ocr/test_processor.py`

**Interfaces:**
- Consumes: 16:9 screenshot (PNG/JPG), expected 10 player IGNs
- Produces: Cropped regions (team scores, 10 player rows) as numpy arrays

- [ ] **Step 1: Implement resize_to_canonical(image) → 1920x1080 using OpenCV INTER_LANCZOS4**
- [ ] **Step 2: Define fixed bounding boxes for 1920x1080:**
  - Team A score: (x, y, w, h)
  - Team B score: (x, y, w, h)
  - Player rows 0-9: each (x, y, w, h) for IGN, ACS, K, D, A, FB columns
- [ ] **Step 3: Implement preprocess_region(region) — grayscale → adaptive threshold (cv2.ADAPTIVE_THRESH_GAUSSIAN_C) → invert if needed**
- [ ] **Step 4: Write unit tests with sample scoreboard images (fixtures)**

---

### Task 2.7: OCR Worker — RapidOCR Integration & Text Extraction

**Files:**
- Modify: `services/ocr-worker/processor.py`
- Create: `tests/ocr/test_ocr.py`

**Interfaces:**
- Consumes: Preprocessed region images
- Produces: Raw OCR text per region with confidence scores

- [ ] **Step 1: Initialize RapidOCR engine (onnxruntime, CPU inference)**
- [ ] **Step 2: Implement extract_text(region) → list of {text, confidence, bbox}**
- [ ] **Step 3: Parse team scores — regex for digits (0-13)**
- [ ] **Step 4: Parse player rows — split columns by position, extract IGN, ACS, K, D, A, FB**
- [ ] **Step 5: Write tests with known scoreboard crops**

---

### Task 2.8: OCR Worker — Fuzzy IGN Matching & Player Mapping

**Files:**
- Create: `services/ocr-worker/matcher.py`
- Create: `tests/ocr/test_matcher.py`

**Interfaces:**
- Consumes: Extracted player rows (10), expected IGNs list (10)
- Produces: Mapped results [{user_id, ign, acs, kills, deaths, assists, first_bloods, confidence}]

- [ ] **Step 1: Implement fuzzy_match(extracted_ign, expected_igns) — Levenshtein distance, return best match if distance < 3**
- [ ] **Step 2: Handle duplicate/ambiguous matches — flag for human review**
- [ ] **Step 3: Map extracted stats to matched user_id — validate numeric ranges (ACS 0-500, K/D/A 0-50, FB 0-10)**
- [ ] **Step 4: Compute overall confidence — average of IGN match confidence + OCR confidence**
- [ ] **Step 5: Write tests — exact matches, typos (Player1 vs Playerl), similar names**

---

### Task 2.8: OCR Worker — FastAPI Endpoint & Response Schema

**Files:**
- Modify: `services/ocr-worker/main.py`
- Create: `services/ocr-worker/schemas.py` (Pydantic models)

**Interfaces:**
- Consumes: `multipart/form-data` — file (screenshot), json (expected_igns)
- Produces: `POST /api/ocr/parse-scoreboard` → structured JSON

- [ ] **Step 1: Define Pydantic schemas — ParseRequest, PlayerStatResult, ParseResponse**
- [ ] **Step 2: Implement endpoint — validate file type/size (max 10MB), parse expected_igns JSON**
- [ ] **Step 3: Pipeline: resize → crop → preprocess → OCR → fuzzy match → validate → response**
- [ ] **Step 4: Return {team_a_score, team_b_score, players: [...], overall_confidence, warnings[]}**
- [ ] **Step 5: Add error handling — corrupt image, wrong aspect ratio, no players detected**

---

### Task 2.9: OCR Verification UI (Human-in-the-Loop)

**Files:**
- Create: `apps/api/src/modules/ocr/ocr.routes.ts`
- Create: `apps/api/src/modules/ocr/ocr.controller.ts`
- Create: `apps/web/src/app/(admin)/matches/[id]/ocr/page.tsx`
- Create: `apps/web/src/components/ocr/OCRVerificationTable.tsx`
- Create: `apps/web/src/components/ocr/StatRowEditor.tsx`

**Interfaces:**
- Consumes: Match ID, uploaded screenshot, OCR worker response
- Produces: `POST /matches/:id/ocr/parse`, `POST /matches/:id/ocr/commit`

- [ ] **Step 1: Implement proxy endpoint — POST /matches/:id/ocr/parse calls Python worker, returns editable preview**
- [ ] **Step 2: Build verification table — editable rows for each player: IGN (dropdown from match players), ACS, K, D, A, FB**
- [ ] **Step 3: Highlight low-confidence cells (red), show OCR confidence per field**
- [ ] **Step 4: Implement commit endpoint — validate all required fields, create PlayerMatchStat records, update Match scores**
- [ ] **Step 5: Add "Re-parse" button to re-upload different screenshot**

---

### Task 2.10: Leaderboard & MVP Calculations

**Files:**
- Create: `apps/api/src/modules/leaderboard/leaderboard.service.ts`
- Create: `apps/api/src/modules/leaderboard/leaderboard.routes.ts`
- Create: `apps/web/src/app/tournaments/[id]/leaderboard/page.tsx`
- Create: `apps/web/src/components/leaderboard/LeaderboardTable.tsx`
- Create: `apps/web/src/components/leaderboard/MVPCard.tsx`

**Interfaces:**
- Consumes: PlayerMatchStat records for tournament
- Produces: `GET /tournaments/:id/leaderboard` — computed stats

- [ ] **Step 1: Implement KDA = (Kills + Assists) / max(1, Deaths)**
- [ ] **Step 2: Implement MVP_Score = (ACS * 0.4) + (Kills * 2) + (Assists * 1) - (Deaths * 1.5) + (FirstBloods * 2)**
- [ ] **Step 3: Aggregate per player across tournament — sum ACS, K, D, A, FB; avg KDA; max MVP_Score**
- [ ] **Step 4: Leaderboard categories — Top Fraggers (total kills), Highest KDA (min 3 maps), Most First Bloods, Tournament MVP (max MVP_Score)**
- [ ] **Step 5: Build leaderboard page — tabbed tables, MVP highlight card with agent icon**

---

### Task 2.11: Player Match History & Agent Stats

**Files:**
- Create: `apps/api/src/modules/stats/stats.routes.ts`
- Create: `apps/web/src/app/players/[id]/page.tsx`
- Create: `apps/web/src/components/stats/PlayerMatchHistory.tsx`
- Create: `apps/web/src/components/stats/AgentPerformance.tsx`

**Interfaces:**
- Consumes: PlayerMatchStat + Match + Tournament
- Produces: `GET /players/:id/stats`, `GET /players/:id/matches`

- [ ] **Step 1: Implement player career stats across all tournaments**
- [ ] **Step 2: Per-agent breakdown — maps played, win rate, avg ACS, KDA per agent**
- [ ] **Step 3: Match history table — date, tournament, team, agent, ACS, K/D/A, result**
- [ ] **Step 4: Build player profile page — public view for community**

---

## Phase 1 Execution Order

1. Task 1.1 → 1.2 → 1.3 → 1.4 (Foundation)
2. Task 1.5 → 1.6 (Tournament + Registration)
3. Task 1.7 (Balancer)
4. Task 1.8 → 1.9 → 1.10 (Format Engines — parallelizable)
5. Task 1.11 (Match Management)
6. Task 1.12 (Activity Log)

## Phase 2 Execution Order

1. Task 2.1 (Socket.io)
2. Task 2.2 → 2.3 → 2.4 (Veto Methods — parallelizable)
3. Task 2.5 (Integration)
4. Task 2.6 → 2.7 → 2.8 → 2.9 (OCR Pipeline)
5. Task 2.10 → 2.11 (Leaderboards)

---

## Dependencies Between Tasks

- 1.3 Auth required before 1.4, 1.5, 1.6, 1.7, 1.12
- 1.2 Prisma required before all API tasks
- 1.5 Tournament CRUD required before 1.6, 1.7, 1.8, 1.9, 1.10
- 1.6 Registration required before 1.7
- 1.7 Balancer output feeds 1.8, 1.9, 1.10
- 1.8/1.9/1.10 all produce Match records used by 1.11
- 2.1 Socket.io required before 2.2, 2.3, 2.4, 2.5
- 2.6/2.7/2.8 sequential (OCR pipeline)
- 2.9 requires 2.8 complete + Match records from Phase 1
- 2.10 requires PlayerMatchStat from 2.9

---

## Test Strategy

- Unit tests for pure logic: balancer, bracket generation, standings calc, fuzzy matcher, MVP formula
- Integration tests for API endpoints: auth, registration, bracket flow, score entry
- E2E tests (Playwright) for critical user flows: register → balance → bracket → score → leaderboard
- OCR tests with fixture images (commit sample scoreboards to `tests/ocr/fixtures/`)

---

## Deployment Notes

- `docker-compose.yml` runs all services locally
- Production: separate containers, PostgreSQL managed, Redis for Socket.io scaling (future)
- OCR worker CPU-only (RapidOCR ONNX), no GPU needed
- Environment variables: DATABASE_URL, JWT_SECRET, OCR_SERVICE_URL=http://ocr-worker:8000, FRONTEND_URL