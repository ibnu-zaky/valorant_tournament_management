# Plan Siap-Deploy (End-to-End) — Valorant Tournament Manager

## 0. Tujuan & Definisi “Siap Deploy”
**Tujuan:** aplikasi bisa di-deploy dan dipakai end-to-end (bukan hanya lolos test lokal).

**Definition of Done (deploy-ready):**
- Semua task `TASKS.md` terbuka selesai (`[x]`), `bash scripts/verify.sh` PASS.
- `docker compose up --build` jalan bersih untuk `postgres`, `api`, `web`, `ocr-worker`.
- Migrasi Prisma ter-apply otomatis saat start (bukan manual ad-hoc).
- Flow utama lolos smoke test produksi-like: register/login → buat turnamen → registrasi tim/solo → balance → generate bracket/league/vct → veto realtime → input skor / OCR commit → leaderboard tampil.
- Konfigurasi env production jelas (`.env.example` lengkap), tidak ada secret hardcode.
- Security baseline: authz role benar, cookie/JWT benar, CORS/origin/socket origin benar, tidak bocor `email/password_hash/token` di response/log.
- Observability minimum: healthcheck API+OCR, log error terstruktur, startup fail-fast bila env wajib kosong.

## 1. Keputusan (Kunci)
- **Deploy:** 1 VPS, Docker Compose, Nginx/Caddy reverse proxy, HTTPS.
- **Topologi (default):** 2 subdomain (cocok shape route sekarang, no rewrite path)
  - `app.<domain>` → web (Next)
  - `api.<domain>` → API (Express + Socket.io)
  - *Alternatif:* 1 domain reverse-proxy (lebih simpel cookie, tapi perlu prefix/proxy rules rapi untuk `/`, `/api`, `/socket.io`).
- **Map pool backend canonical:** 8 map TASKS (Ascent, Bind, Haven, Icebox, Lotus, Pearl, Sunset, Abyss). Prototype boleh tampilkan 7 competitive, tapi backend/veto pakai konstanta 8-map.
- **OCR:** RapidOCR CPU-only (sesuai stack).
- **Registrant source (Gate D0):** opsi A — **persist + list endpoint** solo/duo registrant (migration baru). Balance/UI baca source DB jelas; jangan payload ad-hoc dari UI.

## 2. Env Contract (1 Sumber Kebenaran)
Tambahkan ke `.env.example` + README (tanpa secret):

```env
# runtime
NODE_ENV=production
PORT=4000
DATABASE_URL=
JWT_SECRET=

# web/api origins
FRONTEND_URL=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:4000   # build-time (browser)
OCR_SERVICE_URL=http://ocr-worker:8000      # internal

# postgres
POSTGRES_USER=valorant_dev
POSTGRES_PASSWORD=
POSTGRES_DB=valorant_tourney
```

**Aturan:**
- API listen `PORT`.
- CORS/socket origin pakai `FRONTEND_URL` exact (`credentials: true`).
- `NEXT_PUBLIC_API_URL` **build-time** (di-bake saat `next build`).
- Generate `POSTGRES_PASSWORD` dan `JWT_SECRET` secara terpisah; salin password PostgreSQL ke `DATABASE_URL`.
- Jangan commit `.env`.

## 3. Gap Kritis Saat Ini
- Fungsional belum selesai: task `TASKS.md` masih open (mulai task 52). UI/veto/OCR/leaderboard belum ada.
- Docker/API belum production-safe: `apps/api/Dockerfile` pakai `npm run dev` (tsx watch), bukan build+start; tidak ada `prisma migrate deploy`.
- Docker/Web belum production-safe: `apps/web/Dockerfile` menjalankan `npm run start` tapi tidak build; `next.config.js` belum `output: 'standalone'`.
- Env/kontrak drift: compose pakai `PORT` untuk API tapi app punya ambiguitas; web butuh `NEXT_PUBLIC_API_URL` publik (browser) tapi compose set `http://api:4000` (internal docker); CORS pakai `FRONTEND_URL` tapi `.env.example` tidak punya.
- OCR worker belum ada implementasi (hanya `requirements.txt` + Dockerfile), padahal compose menyalakan service.
- Socket.io belum ada di server (veto tasks 185+).
- Risiko kontrak: party registration sudah tanpa `captain_id` (kapten dari JWT) — frontend task 84 harus ikut kontrak ini.

## 4. Strategi Eksekusi
- Pakai loop `loop.sh` untuk menyelesaikan task `TASKS.md` satu-per-satu (anti context-rot).
- Sisipkan deploy preflight lebih awal (S0) agar integrasi compose/socket/OCR tidak debug dua kali.
- Jangan ubah file terlarang loop: `PROMPT.md`, `AGENTS.md`, `opencode.json`, `loop.sh`, `scripts/`, `.opencode/`, `.github/`, `.env*` (kecuali `.env.example`).
- `loop.sh` menjalankan `opencode run`; ia tidak mengatur provider atau API key. Siapkan provider 9Router dan OpenCode Free di konfigurasi OpenCode lokal terlebih dahulu, lalu pastikan keduanya muncul di `opencode models`. Jangan taruh API key di repo atau file yang di-commit.
- Gunakan model 9Router untuk implementer (`LOOP_MODEL`) dan model OpenCode Free untuk reviewer (`REVIEW_MODEL`). Isi dengan ID persis dari `opencode models`; jangan mengasumsikan nama provider/model.
- `TASKS.md`, `PROGRESS.md`, `PROMPT.md`, `opencode.json`, dan `.opencode/` adalah file lokal yang di-ignore Git, tetapi wajib tersedia di worktree saat loop dijalankan. `TASKS.md` harus punya task `- [ ]` terbuka; urutannya menentukan task yang dipilih.
- Preflight loop mensyaratkan branch selain `main`/`master`, worktree bersih, serta folder log/lock/feedback yang di-ignore. Loop berhenti sebelum mulai jika salah satu syarat ini gagal. Jangan menghapus perubahan kerja untuk meloloskan preflight; review lalu commit atau simpan perubahan secara sengaja.
- Setiap iterasi menjalankan `scripts/guard.sh` dan `scripts/verify.sh`. Task hanya boleh ditandai selesai setelah acceptance criteria terpenuhi dan verify lulus; loop membuat commit untuk perubahan yang lolos. Reviewer berjalan hanya setelah tidak ada task terbuka.

## 5. Roadmap (Urutan)

### Wave 0 — Baseline (manual, sebelum loop)
- Bersihkan artefak lokal: `.playwright-cli/`, `perbaikan.md`, `rangkuman.md`, `Audit Valorant Tournament Manager.md` (jangan commit).
- Putuskan `prototype/ui-prototype.html`: commit terpisah atau restore.
- Commit baseline C1-C5 hardening (jwt/user helper/auth refresh/registration/balancer/matches + tests) yang sudah PASS.
- Review `git status` dan `git diff`; selesaikan/commit perubahan yang memang akan menjadi baseline. Jangan jalankan loop dengan perubahan lokal yang belum ditinjau.
- Pastikan file loop lokal yang di-ignore tersedia (`TASKS.md`, `PROGRESS.md`, `PROMPT.md`, `opencode.json`, `.opencode/`) dan seluruh task sesuai urutan/acceptance criteria yang diinginkan.
- Pastikan 9Router dan OpenCode Free tampil di `opencode models`; catat ID model yang tepat untuk implementer dan reviewer.
- `git status` bersih + `bash scripts/verify.sh` PASS.
- **Exit:** preflight `loop.sh` lolos, termasuk `scripts/guard.sh`, ignore rules, branch non-main, serta sekurangnya satu task terbuka.

### Wave S0 — Deploy Preflight (awal, sebelum feature UI berat)
- `.dockerignore` (`apps/api`, `apps/web`, `services/ocr-worker`): `node_modules`, `.next`, `dist`, `.git`, `logs`, `*.log`.
- **API Dockerfile (prod):** `bun install --frozen-lockfile` → `bun run prisma:generate` → `bun run build` → runtime Node `dist/index.js`.
- **API entrypoint start:** wait DB (retry) → `bunx prisma migrate deploy` → start node. Fail-fast jika env wajib kosong. Jangan `migrate dev`.
- **Web Dockerfile (prod):** `bun install --frozen-lockfile` → `bun run build` (dengan `ARG NEXT_PUBLIC_API_URL` + `ENV NEXT_PUBLIC_API_URL=$ARG`) → `bun run start`. (opsional `output: 'standalone'`).
- **Compose prod-safe:** service env pakai contract; hapus drift `API_PORT`/hardcode; healthcheck postgres+api+ocr; `depends_on: service_healthy`.
- **Health endpoints:** API `/health` (pertahankan), OCR `/health` stub minimal.
- **NEXT_PUBLIC build-time di compose:**
  ```yaml
  web:
    build:
      args:
        NEXT_PUBLIC_API_URL: ${NEXT_PUBLIC_API_URL}
  ```
  Rebuild web image bila URL berubah.
- **Verify:** `docker compose up --build` (minimal postgres+api+web+ocr sehat).

### Gate D0 — Registrant Source (sebelum Wave D / task 101)
- Tambah model/table registrant solo-duo (migration baru, jangan edit migration lama): simpan `tournament_id,user_id,riot_id,duo_partner_riot_id?,rank_weight,status`.
- Endpoint: create/list registrants by tournament (authz jelas).
- `POST /tournaments/:id/balance` baca registrants dari DB (atau source yang jelas); update test.
- **Exit:** UI balance punya source data nyata.

### Wave A–R — Fitur (via `loop.sh`, urutan TASKS.md)
- **A (52, next):** frontend auth; redirect login/dashboard; protected route; auto-refresh via `/auth/refresh`; pakai cookie httpOnly.
- **B (68):** admin tournament CRUD UI.
- **C (84):** public tournament + registration UI. Kontrak party **tanpa `captain_id`** (kapten dari JWT).
- **D (101):** admin balance UI (pakai Gate D0 source).
- **E (107):** knockout engine + tests.
- **F (154):** match management completion + advancement/standings trigger.
- **G (169):** activity log wrapper + query filter/pagination.
- **H (116):** bracket UI.
- **I (131):** league standings/schedule UI.
- **J (138):** VCT hybrid engine.
- **K (147):** VCT hybrid UI.
- **L (162):** match detail + score UI.
- **M (177):** activity log UI.
- **N (185,194,208,226,239):** socket.io + auth + veto RPS/ban-pick/randomizer/integration. CORS/socket origin=`FRONTEND_URL`; auth handshake pakai JWT verify (type access).
- **O (202,219,232,247):** veto UI + socket client reconnect/refresh.
- **P (254,261,268,276):** OCR worker (processor/rapidocr/matcher/fastapi).
- **Q (285,291):** OCR proxy parse+commit + UI verifikasi.
- **R (299,308,315,323):** leaderboard calc/API/UI + player stats/history/UI.

**Aturan loop:** 1 task/iterasi, test dulu, `scripts/verify.sh` PASS, update `TASKS.md`/`PROGRESS.md`, commit. Jangan ubah file terlarang.

### Wave S — Hardening (sebelum klaim deploy-ready)
- Rate limit auth/OCR/abuse endpoints.
- Upload OCR: limit size/type, timeout API→OCR.
- CORS exact origin (`FRONTEND_URL`), cookie `httpOnly; sameSite=lax; secure` di HTTPS.
- Error handler: no stack/secret/PII leak di prod logs/responses.
- Request log ringkas (request id opsional).
- Schema changes (veto/OCR stats) via migration baru saja.

### Wave T — Staging/Smoke/Release
Deploy staging (VPS+Compose+proxy HTTPS), lalu smoke:
1. Register/login/refresh/logout.
2. Admin create tournament OPEN.
3. Register party+solo.
4. Balance (source DB).
5. Generate bracket/league/vct.
6. Veto realtime 2 user (2 browser).
7. Submit skor / OCR parse+commit.
8. Leaderboard + player profile tampil.
9. Restart api/web/ocr → flow masih jalan.
10. Backup/restore volume postgres.

## 6. Urutan Kritis (Jangan Dibalik)
- `Wave 0 → S0 → Gate D0 → A → ... → R → S → T`.
- 52 sebelum UI protected.
- D0 sebelum 101.
- 107+154 sebelum bracket/score/veto/OCR commit.
- 185 sebelum 194/208/226/239/247.
- 254-276 sebelum 285-291.
- 299/315 sebelum 308/323.

## 7. Risiko & Mitigasi
- **Env drift / build-time NEXT_PUBLIC:** kunci contract + build arg compose; rebuild web saat URL berubah.
- **Migrate startup:** wait DB + `migrate deploy` + fail-fast; jangan `migrate dev`.
- **Registrant source belum ada:** selesaikan Gate D0 sebelum UI balance.
- **Socket/cookie cross-subdomain:** CORS exact + credentials + cookie policy HTTPS; uji 2 browser di staging.
- **OCR berat/timeout:** CPU-only, upload limit, timeout proxy, healthcheck.
- **Scope creep:** patuhi 1 task/iterasi, jangan lemahkan test.

## 8. Command Mulai (manual, setelah Wave 0 clean + verify PASS)
Lihat ID model yang tersedia dan gunakan nilai persis yang ditampilkan OpenCode. `LOOP_MODEL` adalah implementer 9Router; `REVIEW_MODEL` adalah reviewer OpenCode Free. Placeholder di bawah harus diganti, bukan dijalankan apa adanya.

```bash
opencode models
```

```bash
tmux new -s vtm-loop
```

Jalankan perintah berikut di shell yang terbuka di dalam tmux, setelah mengganti kedua placeholder:

```bash
LOOP_MODEL="<ID model 9Router>" REVIEW_MODEL="<ID model OpenCode Free>" \
MAX_ITERS=60 ITER_TIMEOUT=25m MAX_RUNTIME_MIN=480 \
STUCK_LIMIT=3 FAIL_REPEAT_LIMIT=4 REVIEW_MODE=final REVIEW_ROUNDS=2 \
bash loop.sh
```

Jangan jalankan dua loop bersamaan di worktree yang sama.

## 9. Konfirmasi Kecil
- Domain final: `app.<domain>` + `api.<domain>` (default plan ini).
- Jika pindah ke 1-domain reverse-proxy, perlu revisi: cookie/CORS lebih simpel, tapi tambah aturan proxy path `/` + `/api` + `/socket.io`.
