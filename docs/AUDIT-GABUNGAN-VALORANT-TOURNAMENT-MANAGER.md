# Audit Gabungan — Valorant Tournament Manager

Tanggal penggabungan: 25 Desember 2026

## Basis dan batasan audit

- Audit Claude yang dilampirkan menyebut `main` pada commit `affe057` (22 Desember 2026).
- Pemeriksaan kedua dilakukan pada working tree lokal branch `audit_1`. Beberapa file web sudah berubah dan `AppShell.tsx` belum dilacak Git. Karena itu, temuan Claude dibandingkan dengan kode yang ada sekarang; temuan dari versi berbeda tidak otomatis dianggap masih berlaku.
- Lampiran Claude melaporkan tes prototype di Chromium, 28 tes API lolos dan 8 gagal, `npm ci` API, serta `next build` berhasil. Hasil tersebut tidak dijalankan ulang untuk working tree ini.
- Halaman aplikasi `/tournaments` sempat diperiksa di browser: empty state terlihat dan tidak terukur overflow horizontal pada ukuran yang dicoba. Empat respons 401 tercatat di console, tetapi snapshot tidak menunjukkan URL request sehingga belum bisa dipastikan apakah itu hanya pemeriksaan sesi anonim. Prototype tidak berhasil dirender di browser; review prototype di bawah berdasarkan kode.
- `.env` tidak dibaca. Temuan credential hanya mengacu pada nilai placeholder yang tertulis di Compose.

## 1. Ringkasan eksekutif

Prototype adalah SPA demo dengan data simulasi dan mencakup banyak layar pemain/admin. Aplikasi Next.js dan Express sudah memiliki dasar autentikasi, pendaftaran party, fitur admin, leaderboard, OCR, serta generator bracket. Namun beberapa alur belum aman untuk dipakai sebagai turnamen nyata: pendaftaran solo tidak tersimpan, balancing menandai hampir semua pemain sebagai cadangan, validasi data roster belum tuntas, dan beberapa transisi status bisa melewati pemeriksaan bisnis.

Kesiapan Docker adalah penghambat rilis: image web tidak membangun Next.js, API memulai mode development, Prisma dijalankan sebelum schema disalin, worker OCR memakai module path yang tidak cocok, migrasi database tidak dijalankan, dan URL API client menunjuk hostname internal Compose.

Tidak disarankan menambah fitur sebelum membenahi persistensi pendaftaran, balancing, validasi status/skor, skema statistik map, dan Docker. Tidak perlu menulis ulang stack.

### Skor working tree yang diperiksa

| Aspek | Prototype | Aplikasi asli + API | Ringkasan |
| --- | ---: | ---: | --- |
| Alur pemain/admin | 8/10 | 4/10 | Prototype menghubungkan banyak layar sebagai demo; pendaftaran solo asli tidak persisten dan jadwal/bracket pemain belum punya UI. |
| Kesesuaian dengan prototype | 10/10* | 5/10 | Dashboard, informasi tanggal/kapasitas, dan beberapa alur pemain belum setara. |
| Visual dan bahasa | 8/10 | 7/10 | Arah visual gelap/lime sudah dekat; halaman asli masih mencampur Indonesia dan Inggris. |
| Mobile dan aksesibilitas | 7/10 | 6/10 | Ada responsivitas, skip link, dan focus style; autocomplete Riot ID belum layak untuk keyboard. |
| Form dan umpan balik | 7/10 | 5/10 | Validasi/loading ada, tetapi pesan/error association dan persistensi belum konsisten. |
| API, autentikasi, keamanan | N/A | 4/10 | Prototype tidak memakai API; backend memiliki kontrol dasar, tetapi ada paparan token dan celah validasi bisnis. |
| Docker | N/A | 2/10 | Susunan build/start/migrasi/alamat API belum siap untuk mesin bersih. |

\* Menilai kelengkapan rancangan alur, bukan kesiapan produksi. Claude memberi skor UX 4/10, efisiensi 6/10, dan maintainability 3/10 untuk commit yang disebut dalam laporannya; pengukuran performa belum direproduksi di working tree ini.

## 2. Temuan yang masih berlaku pada kode saat ini

### Kritis — blokir alur atau deploy

#### C1. Pendaftaran solo/duo tidak disimpan

**Lokasi:** [registration.service.ts](../apps/api/src/modules/registration/registration.service.ts#L45), [registration.routes.ts](../apps/api/src/modules/registration/registration.routes.ts#L26), [schema.prisma](../apps/api/prisma/schema.prisma#L98).

`registerSolo` hanya mengembalikan objek; tidak ada record pendaftaran yang ditulis. Pemeriksaan status hanya mencari captain/team member. Tidak ada model penyimpanan pendaftar solo pada schema saat ini. Fungsi itu juga menghitung bobot dari bagian nama Riot ID, bukan rank pemain.

**Dampak:** respons 201 dan halaman sukses tidak menjamin pendaftaran tersimpan; status pemain tidak dapat dipulihkan. Balancer juga tidak punya sumber data tepercaya untuk pendaftar solo.

**Perbaikan:** tambahkan model pendaftaran tournament solo/duo dan migrasi; cocokkan Riot ID dengan akun yang terautentikasi; ambil bobot dari profil database; simpan pendaftaran sebelum mengembalikan sukses.

Contoh logika setelah model penyimpanan ditambahkan:

```ts
const player = await prisma.users.findUnique({ where: { id: userId } })
if (!player || player.riot_id !== validated.riot_id) {
  throw new HttpError(400, 'Riot ID tidak cocok dengan akun')
}

// Simpan pendaftaran memakai player.rank_weight.
```

#### C2. Balancer backend membuat hanya satu pemain utama per tim

**Lokasi:** [balancer.service.ts](../apps/api/src/modules/balancer/balancer.service.ts#L95).

Semua roster dibagi ke tim, tetapi saat menulis `team_members`, kode menetapkan `is_substitute: idx > 0`. Untuk lima pemain hasil balancing, empat orang selain captain otomatis menjadi substitute.

**Dampak:** roster hasil balancing tidak mencerminkan lima pemain utama; fitur bracket/match yang mengandalkan status pemain utama dapat salah.

**Perbaikan:** pisahkan konsep roster utama dan cadangan dalam input dan hasil balancing. Untuk mode solo, lima anggota yang dialokasikan menjadi utama; cadangan hanya ditandai jika memang berasal dari pendaftaran cadangan.

#### C3. Docker Compose tidak siap menjalankan stack dari awal

**Lokasi:** [apps/web/Dockerfile](../apps/web/Dockerfile#L12), [apps/api/Dockerfile](../apps/api/Dockerfile#L6), [apps/api/package.json](../apps/api/package.json#L15), [services/ocr-worker/Dockerfile](../services/ocr-worker/Dockerfile#L12), [docker-compose.yml](../docker-compose.yml#L30).

- Image web menjalankan `next start`, tetapi tidak menjalankan `next build`.
- Image API menjalankan `npm run dev`, padahal Compose mengatur `NODE_ENV=production`.
- `npm ci` API menjalankan `postinstall: prisma generate` sebelum Dockerfile menyalin folder `prisma/`; build mesin bersih berisiko gagal karena schema belum tersedia.
- File FastAPI ada di `services/ocr-worker/app/main.py`, sementara Dockerfile menjalankan `uvicorn main:app`; module path tidak cocok.
- Compose menunggu PostgreSQL sehat, tetapi tidak menjalankan migrasi schema sebelum API mulai.

**Dampak:** image gagal start/build atau aplikasi berjalan tanpa tabel database. Hasil `next build` dan tes yang dilaporkan Claude tidak membuktikan bahwa Docker Compose dapat berjalan di mesin bersih.

**Perbaikan:** build Next.js dalam image; build dan start API dari `dist`; salin Prisma schema sebelum generate client; jalankan `prisma migrate deploy` melalui migrator/entrypoint; gunakan `uvicorn app.main:app`.

```dockerfile
# Web, setelah source disalin
RUN npm run build
CMD ["npm", "run", "start"]
```

#### C4. Browser diarahkan ke hostname internal Compose

**Lokasi:** [docker-compose.yml](../docker-compose.yml#L52), [api.ts](../apps/web/src/lib/api.ts#L272).

Client melakukan `fetch` dari browser pengguna, tetapi Compose memberi `NEXT_PUBLIC_API_URL=http://api:4000`. Nama `api` hanya bisa di-resolve di jaringan container. Selain itu `NEXT_PUBLIC_*` ditanam ke bundle saat build; environment runtime Compose saja tidak mengganti URL dalam bundle yang sudah dibuat.

**Dampak:** browser pengguna tidak dapat menghubungi API saat aplikasi dijalankan melalui Docker/deploy.

**Perbaikan:** gunakan domain API yang dapat dijangkau browser, atau URL same-origin `/api` dengan rewrite/proxy Next.js ke `http://api:4000`; sediakan nilai public URL saat build bila tetap memakai URL absolut.

```ts
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? '/api'
```

#### C5. Secret dan port internal memakai konfigurasi berisiko untuk deploy

**Lokasi:** [docker-compose.yml](../docker-compose.yml#L6), [docker-compose.yml](../docker-compose.yml#L12), [docker-compose.yml](../docker-compose.yml#L35), [docker-compose.yml](../docker-compose.yml#L66).

Compose memakai password database `postgres`, `JWT_SECRET: change_me`, dan mem-publish port PostgreSQL serta OCR. Cocok sebagai contoh lokal, tidak aman sebagai konfigurasi server publik.

**Perbaikan:** gunakan environment wajib/secret manager, jangan memberi fallback credential produksi, dan publish hanya port yang memang perlu diakses host.

### Penting — integritas data dan alur

#### P1. Pendaftaran party belum memvalidasi roster secara tuntas dan tidak atomik

**Lokasi:** [registration.service.ts](../apps/api/src/modules/registration/registration.service.ts#L92), [registration.service.ts](../apps/api/src/modules/registration/registration.service.ts#L98), [registration.service.ts](../apps/api/src/modules/registration/registration.service.ts#L110).

Hasil pencarian Riot ID yang tidak ada diabaikan, lalu kode memakai `u!.id`. Error dapat menjadi 500 setelah record tim dibuat. Penulisan team/member juga tidak berada dalam transaksi. Pemeriksaan duplikasi hanya mencegah Riot ID berulang di roster yang sama; tidak mencegah akun ikut dua tim pada turnamen yang sama.

**Perbaikan:** ambil dan validasi seluruh akun terlebih dahulu, tolak anggota yang sudah terdaftar pada tournament itu, lalu buat team dan members dalam satu `$transaction`. Tambahkan constraint database yang sesuai.

#### P2. Match dapat langsung ditandai selesai tanpa skor

**Lokasi:** [matches.service.ts](../apps/api/src/modules/matches/matches.service.ts#L101), [matches.routes.ts](../apps/api/src/modules/matches/matches.routes.ts#L50).

Status hanya diperiksa agar bergerak maju. Endpoint admin dapat mengubah `SCHEDULED` langsung ke `COMPLETED`, tanpa hasil/skor. Body `status` juga hanya di-cast ke enum TypeScript, bukan divalidasi saat runtime.

**Dampak:** hasil/klasemen dapat menunjukkan match selesai tanpa pemenang yang sah.

**Perbaikan:** validasi nilai status dengan Zod, izinkan hanya transisi yang berurutan, dan wajibkan hasil terverifikasi sebelum status `COMPLETED`.

#### P3. Status turnamen dapat melompat langsung dari OPEN ke COMPLETED

**Lokasi:** [tournaments.service.ts](../apps/api/src/modules/tournaments/tournaments.service.ts#L55).

Perbandingan urutan menolak status yang sama atau mundur, tetapi menerima lompatan dua tahap. Status yang tidak dikenal juga tidak ditolak secara eksplisit sebelum update Prisma.

**Perbaikan:** validasi status dan pastikan `newStatus` tepat satu tahap setelah status tersimpan; validasi prasyarat sebelum selesai.

#### P4. Hasil statistik tersimpan per match, bukan per map

**Lokasi:** [schema.prisma](../apps/api/prisma/schema.prisma#L168), [schema.prisma](../apps/api/prisma/schema.prisma#L187), [ocr.service.ts](../apps/api/src/modules/matches/ocr.service.ts#L170), [leaderboard.service.ts](../apps/api/src/modules/tournaments/leaderboard.service.ts#L80).

Skor seri disimpan sebagai agregat di `matches`; statistik pemain hanya memiliki `match_id`, tanpa identitas map. Leaderboard menghitung satu record pemain sebagai satu `maps_played`.

**Dampak:** statistik per map dan syarat “minimal tiga map” tidak dapat dihitung dengan benar ketika satu match BO3/BO5 berisi beberapa map.

**Perbaikan:** tambahkan entitas map-match, hubungkan statistik pemain ke map tersebut, dan definisikan ulang aggregate leaderboard.

#### P5. Double round-robin tidak berjalan sesuai opsi; klik ulang menggandakan jadwal

**Lokasi:** [league.service.ts](../apps/api/src/modules/league/league.service.ts#L18), [league.service.ts](../apps/api/src/modules/league/league.service.ts#L38), [league.service.ts](../apps/api/src/modules/league/league.service.ts#L66).

`generateLeague` menghitung jumlah ronde double, tetapi tidak meneruskan `double` ke `generateRoundRobin`; fungsi itu mengabaikan `roundCount` untuk menentukan jumlah ronde. Tidak ada pengecekan jadwal yang sudah dibuat.

**Perbaikan:** teruskan opsi double ke generator, uji jumlah pertandingan untuk tim genap/ganjil, dan tolak atau idempotensikan pembuatan jadwal kedua.

#### P6. Tie-break head-to-head tidak membedakan tim yang seri poin

**Lokasi:** [league.service.ts](../apps/api/src/modules/league/league.service.ts#L180).

Nilai head-to-head yang dijumlahkan berasal dari semua pertandingan sebuah tim, sehingga totalnya sama dengan poin tim; itu tidak membatasi perhitungan ke pertandingan antara tim-tim yang sedang seri.

**Perbaikan:** kelompokkan tim seri terlebih dahulu, lalu hitung poin hanya dari pertandingan di antara anggota kelompok itu.

#### P7. Update profil parsial berpotensi gagal

**Lokasi:** [users.service.ts](../apps/api/src/modules/users/users.service.ts#L20), [update-profile.dto.ts](../apps/api/src/modules/users/dto/update-profile.dto.ts#L3).

Schema mengizinkan `username` atau `email` dikirim sendiri-sendiri, tetapi service selalu menjalankan `findUnique` untuk keduanya memakai nilai non-null assertion. Field yang tidak dikirim bisa membuat pencarian unik tidak valid.

**Perbaikan:** hanya cek field yang ada di DTO, lalu update field tersebut; tambahkan tes PATCH username saja, email saja, dan body kosong.

#### P8. Routing double elimination perlu batas ukuran yang dapat didukung

**Lokasi:** [bracket.service.ts](../apps/api/src/modules/bracket/bracket.service.ts#L55), [bracket.service.ts](../apps/api/src/modules/bracket/bracket.service.ts#L225), [matches.service.ts](../apps/api/src/modules/matches/matches.service.ts#L97).

Generator kini merutekan pemenang dan tim kalah melalui upper/lower bracket serta grand final/reset. Lower-bracket bye untuk jumlah tim non-power-of-two belum didukung; API sekarang menolak format double elimination untuk ukuran tersebut agar tidak menghasilkan bracket yang macet. Single elimination tetap mendukung bye.

**Status:** rute utama diuji; dukungan double elimination dibatasi ke jumlah tim pangkat dua. Uji end-to-end menggunakan database nyata tetap diperlukan.

#### P9. UI publik untuk melihat jadwal/bracket/hasil

**Lokasi:** [tournaments/page.tsx](../apps/web/src/app/tournaments/page.tsx#L22), [detail turnamen](../apps/web/src/app/tournaments/[id]/page.tsx#L91), [bracket admin](../apps/web/src/app/admin/tournaments/[id]/bracket/page.tsx#L65), [league admin](../apps/web/src/app/admin/tournaments/[id]/league/page.tsx#L57), [tournaments.routes.ts](../apps/api/src/modules/tournaments/tournaments.routes.ts#L29), [bracket.routes.ts](../apps/api/src/modules/bracket/bracket.routes.ts#L6), [league.routes.ts](../apps/api/src/modules/league/league.routes.ts#L23).

Temuan awal: daftar pemain hanya meminta `OPEN`; detail menyediakan pendaftaran dan leaderboard, sementara halaman bracket/jadwal yang tersedia berada di area admin. API read tournament/bracket/league saat ini publik.

**Status:** ditangani; halaman publik jadwal/bracket/hasil tersedia di route jadwal turnamen dan daftar turnamen mendukung filter status.

#### P10. Guard admin dapat mengalihkan sesi admin saat refresh

**Lokasi:** [AuthContext.tsx](../apps/web/src/context/AuthContext.tsx#L30), [bracket admin](../apps/web/src/app/admin/tournaments/[id]/bracket/page.tsx#L65), [league admin](../apps/web/src/app/admin/tournaments/[id]/league/page.tsx#L57).

`user` mula-mula null selama pemulihan sesi, tetapi beberapa halaman admin langsung mengalihkan ke dashboard tanpa menunggu `loading` selesai.

**Perbaikan:** tunggu pemulihan auth selesai sebelum memutuskan akses; tampilkan loading terlebih dahulu.

#### P11. Token autentikasi juga dikirim di body respons

**Lokasi:** [auth.routes.ts](../apps/api/src/modules/auth/auth.routes.ts#L12), [auth.routes.ts](../apps/api/src/modules/auth/auth.routes.ts#L40), [api.ts](../apps/web/src/lib/api.ts#L19).

Login/register membuat cookie `HttpOnly`, tetapi body JSON tetap menyertakan `accessToken` dan `refreshToken`.

**Perbaikan:** body respons cukup berisi user; hapus token dari tipe `AuthResponse`. Tambahkan rate limit untuk login/register. CORS dan Helmet sudah ada, tetapi belum terlihat middleware rate limit yang dipasang pada endpoint auth.

### Tambahan — UX, prototype, maintainability

#### U1. Dashboard dan beranda belum menampilkan ringkasan seperti prototype

**Lokasi:** [dashboard/page.tsx](../apps/web/src/app/dashboard/page.tsx#L36), [page.tsx](../apps/web/src/app/page.tsx#L62), [ui-prototype.html](../prototype/ui-prototype.html#L845).

Prototype menampilkan match berikutnya, metrik pemain, aktivitas, dan daftar turnamen. Dashboard aplikasi sekarang terutama berisi tautan navigasi; beranda hanya memberi teks untuk membuka daftar turnamen.

**Status:** fitur belum dibuat. Prioritaskan match berikutnya dan pendaftaran pemain yang benar-benar berasal dari API.

#### U2. Informasi tanggal dan kapasitas tidak ada dalam kontrak turnamen

**Lokasi:** [ui-prototype.html](../prototype/ui-prototype.html#L894), [schema.prisma](../apps/api/prisma/schema.prisma#L98), [api.ts](../apps/web/src/lib/api.ts#L39).

Prototype menampilkan jadwal dan jumlah peserta. Model/type turnamen saat ini tidak mendefinisikan tanggal mulai atau kapasitas, sehingga parity tidak bisa dicapai hanya dengan mengubah UI.

#### U3. Bahasa UI bercampur

**Lokasi:** [detail turnamen](../apps/web/src/app/tournaments/[id]/page.tsx#L96), [pendaftaran solo](../apps/web/src/app/tournaments/[id]/register/solo/page.tsx#L66), [login/page.tsx](../apps/web/src/app/(auth)/login/page.tsx#L13).

Contoh: “Register party”, “View leaderboard”, “Registering...”, dan pesan validasi Inggris di antara teks Indonesia. Pilih bahasa utama dan seragamkan label, status, error, serta loading.

#### U4. Autocomplete Riot ID belum dapat dipakai dengan keyboard

**Lokasi:** [RiotIdAutocomplete.tsx](../apps/web/src/components/RiotIdAutocomplete.tsx#L58).

Saran dibuka/ditutup dengan focus/blur dan dipilih dengan `onMouseDown`; belum ada navigasi panah/Enter dan state combobox ARIA. Tambahkan pola keyboard dan `aria-expanded`, `aria-controls`, serta `aria-activedescendant`.

#### U5. Prototype memiliki beberapa ketidaksesuaian/risiko interaksi

**Lokasi:** [ui-prototype.html](../prototype/ui-prototype.html#L1501), [ui-prototype.html](../prototype/ui-prototype.html#L1545), [ui-prototype.html](../prototype/ui-prototype.html#L1587), [ui-prototype.html](../prototype/ui-prototype.html#L1839), [ui-prototype.html](../prototype/ui-prototype.html#L1201).

- **Selesai:** tabel league kini merender 7 sel sesuai header.
- Validasi Riot ID menolak spasi di bagian nama; pastikan ini cocok dengan format akun yang diterima.
- **Selesai:** skor map mulai kosong; validasi membedakan skor reguler dan overtime, dan nama tim lawan ditampilkan pada label kanan.
- **Selesai:** draft skor disimpan dalam state sehingga render ulang veto tidak menghapus input.
- **Selesai:** dialog memiliki focus trap, penutupan via Escape, dan mengembalikan fokus ke pemicu.

Prototype sudah mengunci aksi veto/skor untuk non-admin di UI; klaim Claude bahwa pemain biasa dapat menyimpan skor tidak berlaku untuk kode saat ini. Layout prototype belum diperiksa visual di browser pada sesi ini.

#### U6. Balancer prototype telah berubah, tetapi perlu invariant untuk duo

**Lokasi:** [makeBalancedTeams](../prototype/ui-prototype.html#L1751).

Klaim lama bahwa algoritma membandingkan rata-rata tidak cocok dengan kode saat ini: implementasi sekarang memilih tim berdasarkan total bobot dan data demo yang disebut Claude dapat seimbang. Namun unit duo tidak dimasukkan bila tidak ada tim yang cukup kapasitas (`teamIndex === -1`); hasil harus memeriksa bahwa semua pemain terdistribusi dan ukuran roster sesuai.

#### U7. Nilai contoh dan konfigurasi pemeliharaan

- **Selesai:** metrik poin tertinggi kini sama dengan pemimpin tabel (18): [ui-prototype.html](../prototype/ui-prototype.html#L992).
- Pool map demo delapan item dipindah ke konstanta bersama, tetapi bukan konfigurasi rotasi resmi: [index.js](../packages/shared/index.js). Verifikasi pool aktif sebelum dipakai pada turnamen sungguhan.
- Listener klik utama prototype sudah memakai satu event delegation; klaim listener menumpuk tidak terkonfirmasi: [ui-prototype.html](../prototype/ui-prototype.html#L2192).
- Activity “Butuh perhatian” sudah dirender oleh `renderAdminAttention`; klaim selalu kosong tidak berlaku: [ui-prototype.html](../prototype/ui-prototype.html#L1511).
- Query logging Prisma selalu menyertakan `query`, termasuk production: [prisma.ts](../apps/api/src/lib/prisma.ts#L9). Matikan atau batasi log query di production.
- **Selesai:** rank dan status memakai shared package untuk API, web, dan prototype; nama map prototype juga memakai konstanta bersama.
- Helper match/bracket yang mirip, controller auth yang tidak dipakai, dan prefix route yang tidak seragam adalah utang maintainability, bukan alasan untuk menulis ulang stack.

## 3. Rekonsiliasi temuan Claude terhadap working tree saat ini

| Temuan lampiran Claude | Status sekarang |
| --- | --- |
| C1 — `Array(teamCount).fill([])` berbagi array | **Tidak berlaku:** `snakeDraft` memakai `Array.from(..., () => [])`; pembagian main/cadangan juga diperbaiki dan diuji. |
| C2 — `GET /matches/:id` membocorkan email/password hash | **Tidak berlaku:** `getMatch` memilih `PUBLIC_USER_SELECT`, yang tidak memuat email/hash. |
| C3 — `getMe/updateMe/updateRank` mengirim password hash | **Tidak berlaku:** query/serializer memakai `PUBLIC_USER_SELECT` dan `toPublicUser`; bug update profil parsial masih ada (P7). |
| C4 — refresh token berlaku sebagai access token dan endpoint refresh belum ada | **Tidak berlaku:** JWT memiliki `type` claim dan route `/auth/refresh` tersedia. Keduanya masih memakai `JWT_SECRET` yang sama, tetapi verifier memeriksa tipe token. |
| C5 — DTO captain UUID dicari sebagai Riot ID | **Tidak berlaku:** DTO saat ini tidak menerima `captain_id`; captain diambil dari `req.user.userId`. |
| C6 — solo/duo tidak persisten | **Sudah ditangani:** pendaftaran solo/duo tersimpan dan diuji. |
| C7 — balancer prototype membandingkan rata-rata | **Sudah berubah:** algoritma sekarang greedy berdasarkan total; kasus contoh Claude tidak direproduksi dari implementasi saat ini. Duo yang tidak muat tetap berisiko hilang (U6). |
| C8 — non-admin bisa mengubah veto/skor | **Sebagian tidak berlaku:** handler dan tombol memeriksa role admin; validasi skor dan nilai awal prototype diperbaiki (U5). |
| C9 — tidak ada data/statistik per map | **Sudah ditangani:** hasil map dan statistik pemain terhubung ke entitas map; lihat P4 untuk kompatibilitas data lama. |
| C10 — generator bracket tidak ada/route selalu null | **Tidak berlaku:** route dan advancement tersedia; ukuran non-power-of-two ditolak untuk double elimination (P8). |
| M1/M2 — prototype status dapat mundur atau menyelesaikan match tanpa skor | **Tidak berlaku:** prototype dan API memvalidasi urutan status; penyelesaian match mensyaratkan hasil valid. |
| M3 — render veto mereset skor | **Tidak berlaku:** draft skor disimpan di state aplikasi (U5). |
| M4 — veto tidak punya urutan aksi | **Sebagian tidak berlaku:** ada urutan tetap dan log berdasarkan klik; undo/reset belum tersedia. |
| M5 — pool map usang | Daftar demo berada di shared package, tetapi tetap statis; pool rotasi resmi perlu diverifikasi sebelum turnamen live (U7). |
| M6 — listener menumpuk | **Tidak ditemukan:** event klik utama dipasang sekali pada document (U7). |
| M7 — edit turnamen mereset status/peserta | **Tidak berlaku:** kode saat ini mempertahankan `found.status` dan `found.teams`. |
| M8 — navigasi mobile tidak punya bracket/pendaftaran | **Sudah ditangani:** bottom nav prototype kini menyediakan Bracket dan Daftar serta dapat digulir horizontal pada layar sempit. |
| M9 — nama tim dan skor overlap pada 375px | **Belum diverifikasi di browser:** prototype tidak bisa dirender melalui browser yang tersedia. |
| M10 — kolom tabel klasemen bergeser | **Sudah ditangani:** baris league prototype sesuai dengan jumlah kolom header (U5). |
| M11 — daftar perhatian admin kosong | **Tidak berlaku:** fungsi pengisi dan pemanggilnya tersedia. |
| M12 — spasi di Riot ID ditolak | Regex tersebut masih ada; pastikan terhadap format Riot ID yang memang ingin didukung (U5). |
| M13 — status match memakai status basi dan skor tidak divalidasi | **Sudah ditangani:** service membaca status DB aktual, transisi berurutan, DTO memvalidasi enum runtime, dan hasil diperiksa sebelum selesai (P2). |
| M14/M15 — double league dan head-to-head salah | **Masih berlaku:** lihat P5–P6. |
| M16 — tidak ada transaksi, duplikasi pemain, balancer salah menandai cadangan | **Sudah ditangani pada alur pendaftaran dan balancing:** roster divalidasi serta disimpan atomik dengan tes duplikasi/substitute. |
| M17 — GET tournament hanya admin | **Tidak berlaku:** `GET /tournaments` dan `GET /tournaments/:id` saat ini publik. Kekurangan yang terkonfirmasi adalah UI publik bracket/jadwal (P9). |
| M18 — status turnamen bisa melompat; update profil parsial | Status kini maju satu tahap dan memeriksa prasyarat; update profil parsial masih perlu ditangani (P7). |
| M19 — dashboard tidak ada dan register tidak memasang cookie | **Tidak berlaku:** halaman dashboard ada dan register menulis cookie. |
| M20 — npm lock mismatch, urutan Prisma, web start, OCR entrypoint | **Perbaikan build/deploy sudah dilakukan;** Compose belum dapat dijalankan di lingkungan ini karena Docker tidak tersedia. |
| M21 — API hostname internal, port terbuka, secret default | **Konfigurasi memakai URL API browser dan secret wajib dari environment;** validasi Compose masih tertunda. |
| M22 — rate limit/log aktivitas tidak lengkap | **Rate limit auth sudah ditambahkan.** Kelengkapan activity log untuk semua mutasi masih di luar verifikasi rencana ini. |
| L1–L4 — rank berulang, CSS bertumpuk, helper duplikat, URL tidak seragam | Rank/map/status kini dikonsolidasikan; utang CSS/helper/URL yang tersisa bukan bagian rencana prioritas ini. |
| L5 — total win/loss tidak konsisten | Metrik poin tertinggi prototype kini cocok dengan pemimpin tabel (18); data demo lain tetap perlu ditinjau saat diganti data nyata. |
| L6 — tombol demo dikira fitur nyata | Prototype memberi label “demo”/“simulasi” di beberapa tempat; pertahankan label itu saat presentasi. |
| L7 — query Prisma dicatat di production | **Masih berlaku:** lihat U7. |
| L8 — web memakai tema terang dan Inggris | **Tidak berlaku untuk tema pada working tree ini:** aplikasi sekarang juga gelap/lime; campuran bahasa tetap ada (U3). |

## 4. Urutan pengerjaan yang disarankan

### Kritis

1. Perbaiki Docker image dan jalankan Compose dari database kosong; benahi entrypoint OCR, Prisma schema/generate, migrasi, serta build web/API.
2. Ganti secret default dan URL browser-to-API.
3. Persistensikan pendaftaran solo/duo.
4. Benahi hasil balancing dan validasi/persistensi roster dalam transaksi.

### Penting

5. Batasi transisi status/skor di backend; validasi Zod dan cegah match COMPLETED tanpa hasil.
6. Benahi statistik per map, league double round-robin, dan head-to-head.
7. Pastikan routing bracket double elimination; tambahkan tes untuk bye dan jumlah tim ganjil.
8. Sediakan jadwal/bracket/hasil untuk pemain dan filter turnamen non-OPEN.
9. Tambahkan rate limit auth dan keluarkan JWT dari body respons.

### Tambahan

10. Samakan bahasa aplikasi, tingkatkan keyboard support autocomplete, dan perbaiki association error form.
11. Rapikan prototype: tabel league, input skor contoh, label tim, persistence state, dialog focus, dan navigasi.
12. Satukan rank/map/status enums ke shared module setelah kontrak data stabil.

## 5. Verifikasi lanjutan

### Status eksekusi urutan rencana

| Butir | Status dan batas |
| --- | --- |
| 1. Docker, Prisma, migrasi, dan build | Perubahan image/Compose selesai; clean startup belum dapat diverifikasi karena Docker tidak tersedia di distro WSL ini. |
| 2. Secret dan URL API | Konfigurasi deploy meminta secret dan URL browser-to-API dari environment. |
| 3. Pendaftaran solo/duo | Persistensi dan validasi akun dikerjakan serta diuji. |
| 4. Balancing dan roster | Bobot rank diambil dari data tepercaya; roster divalidasi dan ditulis atomik. |
| 5. Status dan skor | Transisi berurutan, validasi enum runtime, dan hasil wajib sebelum match selesai. |
| 6. Statistik map dan liga | Hasil/statistik per map, round-robin, dan head-to-head dibenahi. |
| 7. Double elimination | Routing utama diuji; format ini menerima jumlah tim pangkat dua. Ukuran lain ditolak eksplisit; single elimination mendukung bye. |
| 8. Jadwal publik | Halaman jadwal/bracket/hasil dan filter status turnamen tersedia. |
| 9. Auth | Rate limit ditambahkan; JWT hanya dikirim lewat cookie HttpOnly. |
| 10. Bahasa dan aksesibilitas | Teks terjemahan, keyboard autocomplete, dan association error form diperbaiki. |
| 11. Prototype | Tabel, skor, draft state, label tim, fokus dialog, dan navigasi mobile diperbaiki. |
| 12. Shared enums | Rank/status/map demo dipusatkan pada `packages/shared`; API/web/prototype menggunakannya dan tes menjaga kesesuaian Prisma. |

### Validasi yang dijalankan

- `npm --prefix apps/api run build` — lulus.
- `npm --prefix apps/api test` — 19 suite, 133 tes lulus; Jest masih memberi peringatan satu worker dipaksa keluar karena open handle pada test harness socket.
- `npm --prefix apps/web run build` — lulus.
- `VERIFY_DIRS="apps/api apps/web" STEP_TIMEOUT=90s bash scripts/verify.sh` — `RESULT: PASS (8 langkah)`.
- JavaScript inline prototype berhasil diparse dan shared module berhasil diuji dengan Node.
- `git diff --check` — lulus setelah perubahan kode terakhir.
- Pemeriksaan visual browser dan uji Compose belum dilakukan: Chromium tidak terpasang dan Docker CLI tidak tersedia di distro ini. Uji alur database nyata juga masih diperlukan.
