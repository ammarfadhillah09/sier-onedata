# SIER-OneData

**Sistem Standarisasi dan Integrasi Basis Data Induk Lintas Divisi (*Single Source of Truth*)** untuk Kawasan Industri **PT SIER (Surabaya Industrial Estate Rungkut)**.

Aplikasi ini dikembangkan oleh **Tim MARFF (Universitas Kuningan)** sebagai implementasi purwarupa solusi pada kompetisi **Surabaya Innovathon 2026 — Kategori Industri (Kode Masalah: `SIER-04`)**, sekaligus dirancang siap menyuplai data induk terstandar ke ekosistem aplikasi internal PT SIER maupun *dashboard* pemantauan kawasan (`SIER-09`).

---

## Daftar Isi

- [Latar Belakang & Permasalahan (`SIER-04`)](#latar-belakang--permasalahan-sier-04)
- [Solusi & Target Dampak](#solusi--target-dampak)
- [Fitur Utama](#fitur-utama)
- [Matriks Hak Akses (RBAC 5 Unit)](#matriks-hak-akses-rbac-5-unit)
- [Tech Stack & Arsitektur](#tech-stack--arsitektur)
- [Skema Basis Data](#skema-basis-data)
- [REST API Gateway (`v1` Read-Only)](#rest-api-gateway-v1-read-only)
- [Instalasi & Menjalankan Secara Lokal](#instalasi--menjalankan-secara-lokal)
- [Akun Demo (Hasil Seeding)](#akun-demo-hasil-seeding)
- [Struktur Direktori](#struktur-direktori)
- [Tim Pengembang](#tim-pengembang)

---

## Latar Belakang & Permasalahan (`SIER-04`)

Pengelolaan data operasional di kawasan industri PT SIER (data *tenant*, aset/kavling, dan utilitas) pada kondisi eksisting masih berjalan terpisah di masing-masing divisi (*silo*), baik dalam bentuk berkas Excel per divisi, catatan kertas, maupun aplikasi terpisah.

Berdasarkan analisis awal pada proposal terhadap 18 baris data simulasi (`SIER04 Data divisi`) yang mewakili 6 entitas *tenant* di tiga divisi operasional (**Divisi Bisnis**, **Divisi Aset**, dan **Divisi Utilitas**), ditemukan empat pola inkonsistensi utama:

1. **Ketiadaan ID Induk Tunggal (100% kode lokal berbeda)** — Satu perusahaan yang sama dicatat dengan kode berbeda antar-divisi (misalnya `T-01` di Bisnis, `AST-01` di Aset, dan `UT-01` di Utilitas).
2. **Penulisan nama tidak baku (44,44% / 8 dari 18 baris)** — Sebanyak 33,33% baris menghilangkan awalan badan usaha `PT` dan 11,11% menambahkan keterangan bebas seperti `"Cabang"`.
3. **Konflik kode kavling lintas divisi (33,33% / 2 dari 6 *tenant*)** — Perbedaan pencatatan kavling untuk *tenant* yang sama antar-divisi (misalnya `K-08` vs `K-09` atau `K-11` vs `K-12`).
4. **Duplikasi pencatatan 3 kali lipat** — 6 entitas *tenant* tercatat berulang menjadi 18 baris terpisah, memperlambat proses rekonsiliasi laporan bulanan hingga **3 hari (72 jam)** serta berisiko memutus riwayat data saat terjadi pergantian PIC (*Person in Charge*).

Sesuai batasan kerahasiaan data mitra pada tantangan `SIER-04`, **SIER-OneData** memfokuskan pengelolaan pada data prioritas operasional (*Master Tenant*, *Master Lokasi/Kavling*, dan *Master Utilitas*), sementara data rahasia **Keuangan dan SDM tetap terisolasi di luar sistem**.

---

## Solusi & Target Dampak

SIER-OneData menggabungkan pendekatan teknologi (portal web validasi otomatis, basis data relasional terpusat, *audit log* berintegritas kriptografis, dan REST API) dengan tata kelola proses lintas divisi:

| Aspek | Kondisi Eksisting | Target Solusi SIER-OneData |
| --- | --- | --- |
| **Identitas & Format Data** | Kode lokal terpisah (`T-xx`, `AST-xx`, `UT-xx`), nama tidak seragam | **1 ID Induk Tunggal** (`SIER-TNT-xxx`) + normalisasi otomatis berbasis **Kamus Data**, target **>= 80%** data berformat standar |
| **Duplikasi & Konflik** | Input berulang 3x lipat & selisih kavling lintas divisi | **0 duplikasi** *master data* & deteksi **100%** anomali di *Validation & Conflict Gate* |
| **Waktu Rekap Bulanan** | Rekonsiliasi manual Excel/kertas hingga **72 jam (3 hari)** | Konsolidasi otomatis pada *dashboard* + ekspor PDF/Excel menjadi **< 12 jam** (efisiensi hingga **83,33%**) |
| **Pergantian PIC** | Riwayat pencatatan rentan terputus | *Audit Log* permanen (*append-only*) bertanda tangan **HMAC-SHA256** & fitur serah terima akun PIC oleh Divisi IT |
| **Integrasi Sistem Lama** | Aplikasi berjalan terpisah (*silo*) | Tabel jembatan `code_mappings` + **REST API Gateway (JSON Read-Only)** agar aplikasi eksisting & *dashboard* `SIER-09` tetap berjalan tanpa dibongkar ulang |

---

## Fitur Utama

1. **Portal Autentikasi & Simulasi 5 Role RBAC (`/login`, `/aktivasi`, `/lupa-kata-sandi`)**
   - Autentikasi berbasis sesi JWT (`HTTP-only cookie`) dengan tombol *Simulasi Akses Cepat* untuk 5 unit kerja pada halaman login.
   - Mendukung aktivasi akun PIC baru melalui token sekali pakai (`SHA-256`, masa berlaku 24 jam).

2. **Dashboard Khusus per Role (`/dashboard`)**
   - **Dashboard Eksekutif (Sekretariat)**, serta tampilan operasional untuk **Divisi Bisnis**, **Divisi Aset**, **Divisi Utilitas**, dan **Divisi IT**.
   - Menyajikan metrik KPI *tenant* aktif, tingkat okupansi kavling, *Data Health Score*, grafik kepatuhan & distribusi zona (`Recharts`), daftar konflik aktif, serta pratinjau & ekspor laporan bulanan ke format **PDF** dan **Excel (`.xlsx`)**.

3. **Direktori Data Induk Terpadu (`/master-data`)**
   - Mengelola **Master Tenant** (`SIER-TNT-xxx`), **Master Lokasi/Kavling** (`K-01` dst., termasuk dukungan skenario *Multi-Tenant* & *Expansion* melalui `LocationOccupancy`), dan **Master Utilitas** (Air Industri, Listrik, IPAL).
   - Dilengkapi tampilan **Profil Tenant 360** dan jembatan pemetaan kode lokal lintas divisi (`T-xx`, `AST-xx`, `UT-xx`), dengan pembatasan hak ubah (*Edit* vs *Read-Only*) sesuai pemilik data.

4. **Mesin Validasi Otomatis & *Validation Gate* (`/validation-gate`)**
   - Mendukung unggah berkas **Excel (`.xlsx`)** lintas divisi maupun pembuatan templat Excel standar.
   - Otomatis memeriksa kelengkapan kolom wajib, menyeragamkan awalan badan usaha `PT`, menandai imbuhan bebas (seperti `Cabang`, `Branch`, `Unit`, `Pusat`), menghitung kemiripan nama (*fuzzy matching* Levenshtein), mendeteksi duplikasi NIB/NPWP maupun entri ganda, dan mendeteksi selisih kode kavling antar-divisi.
   - **Proteksi Isolasi Data Rahasia**: Memblokir kolom terlarang terkait Keuangan & SDM (`keuangan`, `finance`, `gaji`, `salary`, `payroll`, `sdm`, `hr`, `invoice`, `tagihan`, `rekening`, `pajak_pribadi`) saat proses impor.
   - Menyediakan antrean **Validation & Conflict Gate** (`PENDING`, `APPROVED`, `RESOLVED`, `REJECTED`) beserta alur resolusi konflik yang diarahkan ke divisi berwenang.

5. **Riwayat *Audit Log* Permanen & Terverifikasi HMAC-SHA256 (`/audit-logs`)**
   - Mencatat setiap operasi pembuatan, pembaruan, persetujuan validasi, maupun aktivasi/serah terima akun PIC lengkap dengan nilai *before/after* (`before_json`, `after_json`) dan identitas pelaku (`AUD-{YYYY}-{NNN}`).
   - Setiap baris log ditandatangani menggunakan **HMAC-SHA256** (`AUDIT_HMAC_SECRET`) dan diverifikasi integritasnya untuk mendeteksi manipulasi data, serta dapat difilter dan diekspor ke PDF/Excel.

6. **Modul Tata Kelola Teknis — Khusus Divisi IT (`/tata-kelola`)**
   - **Kamus Data Standar**: Pengaturan aturan validasi dinamis (`PREFIX`, `REGEX`, `DUPLICATE_CHECK`, dan aturan `SYSTEM_LOCK` untuk isolasi data rahasia).
   - **Manajemen Akun & Serah Terima PIC**: Pembuatan akun PIC baru dengan tautan aktivasi, pengaturan *role*, dan penonaktifan/pengaktifan akun saat mutasi pegawai tanpa memutus jejak audit.
   - **REST API Gateway & Live Tester**: Dokumentasi interaktif dan pengujian langsung *endpoint* JSON *Read-Only* untuk integrasi ke aplikasi eksisting dan *dashboard* `SIER-09`.

---

## Matriks Hak Akses (RBAC 5 Unit)

| Unit / Role | Kode Role | Kepemilikan & Hak Akses Sistem | Rute Utama |
| --- | --- | --- | --- |
| **Divisi Bisnis** | `BISNIS` | **CRUD** Master Tenant & pemetaan `T-xx`; *Read-Only* Lokasi & Utilitas; eksekusi konflik *Multi-Tenant* & normalisasi nama *tenant* | `/dashboard`, `/master-data`, `/validation-gate`, `/audit-logs` |
| **Divisi Aset** | `ASET` | **CRUD** Master Lokasi/Kavling & pemetaan `AST-xx`; *Read-Only* Tenant & Utilitas; eksekusi konflik kavling ganda (`DOUBLE_KAVLING`) | `/dashboard`, `/master-data`, `/validation-gate`, `/audit-logs` |
| **Divisi Utilitas** | `UTILITAS` | **CRUD** Master Utilitas (`WATER`, `ELECTRICITY`, `IPAL`) & pemetaan `UT-xx`; *Read-Only* Tenant & Lokasi; eksekusi validasi meter utilitas | `/dashboard`, `/master-data`, `/validation-gate`, `/audit-logs` |
| **Divisi IT** | `IT_ADMIN` | Pengelola tata kelola teknis (akun PIC, Kamus Data, REST API Gateway); tidak mengubah data operasional harian | `/tata-kelola`, `/dashboard`, `/master-data`, `/validation-gate`, `/audit-logs` |
| **Sekretariat** | `SEKRETARIAT` | *Read-Only* seluruh data induk, pemantau Dashboard Eksekutif & Audit Log, serta ekspor laporan bulanan (PDF/Excel) | `/dashboard`, `/master-data`, `/audit-logs` |

---

## Tech Stack & Arsitektur

- **Framework**: Next.js `16.5.1` (App Router & Turbopack), React `19.3.1`, TypeScript `5`
- **Styling & Visualisasi**: Tailwind CSS `4.3.3`, Lucide React (`lucide-react`), Recharts (`recharts`)
- **Database & ORM**: PostgreSQL + Prisma ORM `7.10.1` (`@prisma/adapter-pg`, `pg`)
- **Keamanan & Autentikasi**: `jose` (JWT HS256 cookie `sier_session`), `bcryptjs` (hashing kata sandi), Node `crypto` (HMAC-SHA256 *audit log*, SHA-256 token aktivasi, `timingSafeEqual` untuk validasi `X-API-Key`)
- **Ekspor & Impor Dokumen**: `xlsx` & `exceljs` (`.xlsx`), `jspdf` & `jspdf-autotable` (`.pdf`)

---

## Skema Basis Data

Pada proposal awal dirancang 7 tabel konseptual (`users`, `kamus_data`, `audit_logs`, `master_tenant`, `master_lokasi`, `master_utilitas`, `mapping_kode_lokal`). Pada implementasi aktual di [`prisma/schema.prisma`](prisma/schema.prisma), skema dikembangkan menjadi **9 model PostgreSQL** untuk mendukung antrean resolusi konflik (*Validation Gate*) dan skenario *multi-tenant* / ekspansi kavling:

1. `User` (`users`) — Akun PIC, *role* RBAC, status aktif, dan token aktivasi.
2. `Tenant` (`tenants`) — Data induk perusahaan dengan ID Induk Tunggal (`sier_tenant_code`), NIB/NPWP, sektor industri, dan status sewa.
3. `Location` (`locations`) — Data fisik kavling (`sier_kavling_code`), blok zona, luas lahan (`area_sqm`), dan status okupansi.
4. `LocationOccupancy` (`location_occupancies`) — Tabel relasi *many-to-many* antara `Location` dan `Tenant` (mendukung peran `PRIMARY`, `CO_TENANT`, dan `EXPANSION` beserta nomor kontrak).
5. `CodeMapping` (`code_mappings`) — Jembatan kode lokal tiap divisi (`BISNIS`: `T-xx`, `ASET`: `AST-xx`, `UTILITAS`: `UT-xx`) menuju ID Induk Tunggal.
6. `UtilityRecord` (`utility_records`) — Catatan layanan `WATER`, `ELECTRICITY`, dan `IPAL` beserta nomor meter dan pemakaian bulanan.
7. `ValidationGate` (`validation_gates`) — Antrean pelaporan konflik & normalisasi (`DUPLICATE_TENANT`, `DUPLICATE_ENTRY`, `DOUBLE_KAVLING`, `MULTI_TENANT_KAVLING`, `FORMAT_MISMATCH`).
8. `AuditLog` (`audit_logs`) — Catatan jejak perubahan permanen (*before/after JSON*) beserta `hmac_hash`.
9. `ValidationRule` (`validation_rules`) — Parameter aturan Kamus Data dinamis yang dikelola oleh Divisi IT.

---

## REST API Gateway (`v1` Read-Only)

Seluruh *endpoint* di bawah `/api/v1/*` bersifat **Read-Only (`GET`)**, mengisolasi data Keuangan & SDM, serta mewajibkan header autentikasi:

```http
X-API-Key: <nilai REST_API_KEY pada .env>
```

| Endpoint | Fungsi | Parameter Query / Path |
| --- | --- | --- |
| `GET /api/v1/tenants` | Mengambil daftar seluruh *tenant* terstandar, daftar kavling aktif, dan `mapping_kode_lokal` | `status`, `industry_sector`, `search`, `page`, `limit` |
| `GET /api/v1/locations` | Mengambil daftar kavling beserta status okupansi dan daftar *tenant* penghuni | `occupancy_status`, `zone_block`, `tenant_id`, `search`, `page`, `limit` |
| `GET /api/v1/locations/{kode_kavling}` | Mengambil detail kavling spesifik (mis. `K-01`) beserta *tenant* dan kode lokal | Path: `kode_kavling` |
| `GET /api/v1/mapping` | Mengambil daftar pemetaan hunian dan kode lokal lintas divisi | `division`, `local_code`, `kavling_code`, `sier_tenant_code`, `tenant_id`, `search`, `page`, `limit` |
| `GET /api/v1/mapping/{kode_lokal}` | Menerjemahkan kode lokal divisi (`T-01`, `AST-01`, `UT-01`) ke ID Induk Tunggal (`SIER-TNT-xxx`) | Path: `kode_lokal` |
| `GET /api/v1/utilities` | Mengambil data layanan utilitas secara keseluruhan atau berdasarkan kavling (`?kavling=K-01`) | `kavling`, `utility_type`, `billing_period`, `tenant_id`, `location_id`, `search`, `page`, `limit` |

Contoh permintaan menggunakan `curl`:

```bash
curl -X GET "http://localhost:3000/api/v1/locations/K-01" \
  -H "X-API-Key: sier_dev_api_key_2026"
```

---

## Instalasi & Menjalankan Secara Lokal

### Prasyarat

- **Node.js** (disarankan v20+) & **npm**
- **PostgreSQL** aktif (lokal maupun *cloud*)

### Langkah-langkah

1. **Kloning repositori & masuk ke direktori proyek**
   ```bash
   git clone <url-repositori>
   cd sier-onedata
   ```

2. **Instalasi dependensi** *(otomatis menjalankan `prisma generate` melalui script `postinstall`)*
   ```bash
   npm install
   ```

3. **Konfigurasi variabel lingkungan**
   Salin `.env.example` menjadi `.env`, lalu sesuaikan nilainya:
   ```bash
   cp .env.example .env
   ```
   Variabel yang digunakan pada `.env`:
   ```env
   DATABASE_URL="postgresql://user:password@localhost:5432/sier_onedata"
   # Opsional jika menggunakan koneksi langsung terpisah untuk Prisma CLI/seed:
   # DIRECT_URL="postgresql://user:password@localhost:5432/sier_onedata"
   JWT_SECRET="ganti_kunci_rahasia_jwt"
   AUDIT_HMAC_SECRET="ganti_kunci_rahasia_hmac"
   REST_API_KEY="sier_dev_api_key_2026"
   ```

4. **Sinkronisasi skema database ke PostgreSQL**
   ```bash
   npx prisma db push
   ```

5. **Isi data awal & akun demo (*seeding*)**
   ```bash
   npm run db:seed
   ```
   Perintah ini akan mengisi 5 akun resmi PIC, 7 *Master Tenant* (`SIER-TNT-001` s.d. `SIER-TNT-007`), 9 lokasi kavling (`K-01` s.d. `K-09`), 21 pemetaan kode lokal, catatan utilitas periode `2026-11`, 4 antrean `ValidationGate` (`VG-2026-001`..`004`), 4 aturan Kamus Data bawaan, serta 5 `AuditLog` terverifikasi HMAC-SHA256.

6. **Jalankan server pengembangan**
   ```bash
   npm run dev
   ```
   Buka [http://localhost:3000](http://localhost:3000) pada peramban (otomatis diarahkan ke `/login`).

### Perintah Tambahan

- `npm run build` — Membangun aplikasi produksi Next.js
- `npm run start` — Menjalankan hasil *build* produksi
- `npm run lint` — Menjalankan pemeriksaan ESLint

---

## Akun Demo (Hasil Seeding)

Semua akun di bawah ini dibuat otomatis oleh [`prisma/seed.ts`](prisma/seed.ts) dengan kata sandi bawaan: **`SierOneData2026!`** *(juga tersedia lewat tombol Simulasi Akses Cepat di halaman `/login`)*.

| Divisi / Unit | Role | Email Korporat | Nama PIC |
| --- | --- | --- | --- |
| **Divisi IT** | `IT_ADMIN` | `admin.it@sier.id` | Budi Santoso (Admin Sistem IT) |
| **Divisi Bisnis** | `BISNIS` | `pic.bisnis@sier.id` | Rina Wijaya (PIC Divisi Bisnis & Pemasaran) |
| **Divisi Aset** | `ASET` | `pic.aset@sier.id` | Hendra Pratama (PIC Divisi Manajemen Aset) |
| **Divisi Utilitas** | `UTILITAS` | `pic.utilitas@sier.id` | Agus Kurniawan (PIC Divisi Utilitas & Lingkungan) |
| **Sekretariat** | `SEKRETARIAT` | `sekretariat@sier.id` | Dewi Lestari (Sekretariat Perusahaan / Auditor) |

---

## Struktur Direktori

```text
sier-onedata/
├── prisma/
│   ├── schema.prisma          # Skema 9 model PostgreSQL & enum RBAC/validasi
│   └── seed.ts                # Seeder data awal, akun PIC, dan audit log HMAC
├── src/
│   ├── proxy.ts               # Proteksi rute portal berbasis JWT cookie
│   ├── app/
│   │   ├── (portal)/          # Halaman terautentikasi: dashboard, master-data,
│   │   │                      # validation-gate, audit-logs, tata-kelola
│   │   ├── api/               # Endpoint internal (/api/*) & REST API Gateway (/api/v1/*)
│   │   ├── login/             # Halaman masuk & simulasi cepat 5 role RBAC
│   │   ├── aktivasi/          # Halaman aktivasi akun PIC via token
│   │   └── lupa-kata-sandi/   # Halaman panduan pemulihan akses akun PIC
│   ├── components/            # Komponen UI per modul (dashboard, master-data, tata-kelola, dll.)
│   ├── context/               # React Context (AuthContext, DataContext, BreadcrumbContext)
│   ├── lib/                   # Utilitas auth, RBAC, HMAC audit, validationEngine, eksport PDF/Excel
│   └── types/                 # Definisi tipe TypeScript untuk API & frontend
├── .env.example               # Templat variabel lingkungan
├── next.config.ts             # Konfigurasi Next.js & Turbopack
└── package.json               # Daftar dependensi & skrip npm
```

---

## Tim Pengembang

**Tim MARFF — Universitas Kuningan** *(Surabaya Innovathon 2026 — Tahap Audisi | Industri `SIER-04`)*

- **Mu'ammar Fadhillah** — Ketua Tim
- **Muhamad Rafly Irhandy** — Frontend Developer
- **Fajar Halim** — Backend Developer
- **Muhammad Fahmi Firmansyah** — Perancang Proposal
- **Malika Shalshabila Auralina** — UI/UX Desainer
