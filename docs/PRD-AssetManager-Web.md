# PRD - Asset Manager Web (versi Indonesia)

Status: DRAFT 2.2 | Tanggal: 2026-12-21
Sumber analisis: `AssetManager.exe` + folder instalasi "Asset Manager 2025 Enterprise" (Kaizen Software Solutions, v4.3.1007.0) + user guide (.chm) + skema SQL tertanam di `DAL.dll` (schema versi 65).
Target stack (FINAL, update draft 2): **TypeScript (Next.js)**, **Supabase** (database, auth, storage), deploy **Vercel**, antarmuka **Bahasa Indonesia**. Permintaan awal Rust diganti TypeScript atas keputusan pengguna.

---

## 1. Ringkasan

### 1.1 Apa produk aslinya
Aplikasi desktop Windows (.NET 8 WinForms + DevExpress) untuk **mencatat dan melacak aset perusahaan**. Database Firebird 2.1.7 (embedded atau server TCP 3050). Gaya antarmuka mirip Outlook. Dua edisi: Standard (1 PC) dan Enterprise (multi user di jaringan).

Alur inti: input/impor aset -> cetak label barcode -> pinjamkan (check-out) ke personel -> kembalikan (check-in) -> audit berkala -> servis -> laporan.

### 1.2 Tujuan produk web
1. Ganti aplikasi desktop jadi **website multi-user** yang siap pakai, tanpa instalasi.
2. Semua teks UI dalam **Bahasa Indonesia** (siap multi-bahasa).
3. Data di **Supabase (PostgreSQL)**, auth, dan storage file.
4. Deploy di **Vercel**.
5. Kode pakai **TypeScript** (frontend + API) di Next.js.

### 1.3 Bukan tujuan (versi 1)
- Tidak menyalin kode, ikon, teks, atau tampilan persis dari produk asli. Fitur dan alur dibangun ulang secara mandiri.
- Tidak migrasi dari Firebird. Mulai data kosong, isi lewat impor CSV.
- Tidak aplikasi mobile native (web responsif + kamera untuk scan cukup).

### 1.4 Catatan hukum
Asset Manager adalah software komersial berlisensi (Enterprise USD 799 pada guide). Rebuild boleh dilanjutkan bila pengguna **memiliki lisensi / izin**, atau bila produk web ini dirancang sebagai produk baru dengan fitur setara (kategori fitur umum, bukan salinan). Jangan pakai nama, logo, atau materi Kaizen. Nama produk web: **TBD** (usulan: nama sendiri).

---

## 2. Pengguna dan peran

Aplikasi asli: 1 password database global + mode read-only. Tabel `Users` cuma simpan nama. Tidak ada peran. Web butuh peran nyata.

| Peran (usulan) | Hak |
|---|---|
| Admin | Semua, termasuk pengaturan, user, impor, hapus, backup |
| Pengelola Aset | CRUD aset, personel, vendor, servis, audit, impor, laporan |
| Operator | Check-out, check-in, audit scan, lihat data (padanan "read-only + boleh check-in/out" di aplikasi asli) |
| Pembaca | Lihat dan ekspor saja |

**Multi-tenant (KEPUTUSAN: banyak perusahaan).** Tiap perusahaan = 1 organisasi, data terpisah penuh lewat `org_id` + RLS. Satu user bisa jadi anggota beberapa organisasi dengan peran berbeda. Tambahan fitur: daftar/buat organisasi, undang anggota via email, pindah organisasi, peran per organisasi. Opsional: super admin platform (kelola semua organisasi, paket langganan) - Fase 3.

---

## 3. Ruang lingkup fitur

### 3.1 MVP (Fase 1) - dipecah 1A dan 1B (keputusan 2026-12-19)
- **1A (selesai kode):** impor CSV (aset, personel, vendor; periksa dulu + semua-atau-tidak), template unduhan, ekspor CSV, pencarian global + scan nomor (keyboard wedge).
- **1B-1 (selesai kode):** label barcode PDF di kertas A4 (keputusan pengguna: **A4**, bukan Dymo roll). Code 128 dari nomor aset, 5 ukuran stiker A4 + 1 layout HVS biasa (potong sendiri), mulai dari posisi ke-N (sisa lembar), salinan per aset, kalibrasi geser X/Y.
- **1B-2 (berikut):** laporan inti + cetak/PDF, foto dan lampiran, kelola nilai pilihan (picklist) dari UI.
- Sudah ada sejak Fase 0: login, peran, multi-organisasi, undangan, CRUD aset/personel/vendor, check-out/in, audit, opsi laporan.

Daftar MVP lengkap:
- Login, peran, **multi-organisasi (tenant)**, undang anggota
- Aset (CRUD, tipe hierarkis, lokasi hierarkis (pohon di /master, SELESAI KODE 2026-12-21), foto, lampiran, catatan)
- Personel (CRUD, grup hierarkis, foto, status aktif/nonaktif)
- Vendor (CRUD)
- Check-out / check-in (satuan dan massal), jatuh tempo, riwayat
- Nilai pilihan (Status, Kondisi, Jabatan, Tipe Servis, Status Personel)
- Pencarian cepat + pencarian global
- Impor CSV, ekspor CSV
- Label barcode (PDF) + scan barcode via keyboard-wedge
- Audit / stocktake (tempel daftar barcode)
- Laporan inti + ekspor PDF/CSV
- Opsi: header/footer laporan, logo (SELESAI KODE 2026-12-21, migrasi 0011), tahun fiskal

### 3.2 Fase 2 (urutan prioritas: depresiasi dulu)
Urutan keputusan pengguna 2026-12-19: **2A Depresiasi** lebih dulu. 2B dan 2C urutan menyusul (saran: servis, lalu email).
- **2A Keuangan aset + 5 metode depresiasi + laporan depresiasi** (jadwal tahunan, bulanan, ringkasan keuangan, garansi). Wajib verifikasi rumus lewat decompile sebelum dibangun.
- 2B Servis aset + jadwal servis + laporan servis (SELESAI KODE 2026-12-19, belum diuji ke Supabase sungguhan)
- 2C Pengingat keterlambatan via email otomatis (cron harian) (SELESAI KODE 2026-12-19, belum diuji ke Supabase + Resend sungguhan)
- 2D Perjanjian pinjam (loan agreement), kontrak servis (service agreement) (SELESAI KODE 2026-12-19: kelola + pilih di aset + tampil di detail; teks tampil di struk 2H; belum diuji ke Supabase sungguhan)
- 2E Field kustom per tipe aset (padanan Fields / FieldTemplates / UDF) (SELESAI KODE 2026-12-19: field menempel di tipe + diwarisi turunan, nilai di `assets.custom` jsonb; belum diuji ke Supabase sungguhan; belum ada di CSV/laporan)
- 2F Tampilan kolom kustom per user (SELESAI KODE 2026-12-19: daftar aset saja; pilih + urut kolom per user per organisasi, termasuk field kustom 2E, urut lewat klik judul kolom; belum diuji ke Supabase sungguhan; personel/vendor belum)
- 2G Scan barcode via kamera browser (SELESAI KODE 2026-12-19: tombol kamera di check-out/in, audit, form aset (isi nomor), dan header (cari); `@zxing/browser`, tanpa migrasi DB; belum dicoba di HP sungguhan)
- 2H Tanda tangan di struk check-out, cetak struk (SELESAI KODE 2026-12-19: halaman `/receipt` A4 potret, teks perjanjian pinjam di atas tanda tangan; belum diuji ke Supabase sungguhan, belum dicetak fisik)

### 3.3 Fase 3
- 3A Pelepasan aset / disposal: alasan, metode, harga jual, biaya (SELESAI KODE 2026-12-19: migrasi 0008, RPC `dispose_asset`/`reinstate_asset`, form `/assets/[id]/dispose`, laporan "Aset dilepas"; aset dilepas keluar dari pinjam/audit/susut/servis/pengingat; belum diuji ke Supabase sungguhan)
- (DIBATALKAN) migrasi dari Firebird: pengguna mulai dari data kosong
- 3B Template impor tersimpan (SELESAI KODE 2026-12-19: migrasi 0009 `import_templates` (pemetaan field -> judul kolom, jsonb, maks 20 per jenis), pemetaan kolom di `/import` dengan contoh isi, simpan/ganti/hapus template; belum diuji ke Supabase sungguhan). Belum: mode "Update" (timpa data yang ada), pemisah/qualifier bebas, nilai picklist baru dibuat otomatis
- 3C API publik + webhook (SELESAI KODE 2026-12-19: migrasi 0010; kunci API baca saja `/api/v1/*`, 11 peristiwa webhook bertanda tangan HMAC, antrean + retry, UI `/settings/api`, docs/API.md; belum diuji ke Supabase/Vercel sungguhan). Belum: API tulis, rate limit, edit endpoint, rotasi secret
---

## 4. Kebutuhan fungsional

### 4.1 Aset
**Field (dari skema + form asli):**
Nomor Aset (barcode, unik, otomatis atau manual), Nama/Deskripsi, Tipe Aset, Lokasi, Pabrikan, Merek, Model, No. Seri, Status, Kondisi, Catatan, Foto, Dipinjam oleh (custodian), Tanggal Jatuh Tempo, Sertakan di Audit (ya/tidak), Perjanjian Pinjam, Aset Induk (parent), Pemilik (personel / grup), Departemen, Kontrak Servis.

**Tab keuangan:** Vendor, Kode Akun, No. PO, Harga Beli, Nilai Pasar, Nilai Sisa (scrap), Tgl Beli, Tgl Mulai Pakai, Akhir Garansi, Masa Manfaat (tahun), Metode Depresiasi.

**Tab lain:** Servis, Catatan dan Lampiran, Riwayat.

**Aturan:**
- Nomor aset **otomatis** (urutan sistem) atau **manual** (isi sendiri / scan barcode yang sudah ada). Harus unik.
- Tipe aset punya pohon (induk-anak). Node "Semua Tipe" di akar. Tipe bisa punya **kode akun default** dan **prefix/penetapan barcode default**.
- Lokasi punya pohon, punya barcode lokasi.
- Mengetik nilai baru di kolom Tipe / Lokasi / Vendor langsung **membuat** nilai baru.
- Setiap perubahan lokasi/status tercatat di riwayat.
- Tombol cepat: Audit, Check-out (F3), Check-in.
- Daftar aset: urut per kolom, geser kolom, pilih kolom tampil, filter folder tipe/lokasi, pencarian cepat (nama/nomor), pilih banyak baris, ekspor CSV, cetak barcode.

### 4.2 Personel
Field: Nama depan/belakang, Email, Telp kerja/rumah/HP, Pager (opsional, bisa dibuang), Nomor Personel (otomatis/manual, juga untuk barcode lencana), Jabatan, Grup (pohon, ada Cost Center), Status (Aktif/Nonaktif), Foto, Catatan, Lampiran.
- Filter Aktif / Nonaktif / Semua. Pencarian: nama, nomor, grup, jabatan.
- Tab "Aset Dipinjam" (daftar aset yang sedang dipegang, tombol check-in/out/buka) dan tab Riwayat.
- Cetak barcode lencana.

### 4.3 Vendor
Nama, Nomor Vendor (unik, wajib), Telp, Website, Email, Kontak, Alamat 1-2, Kota, Provinsi, Kode Pos, Negara, Catatan, Lampiran. Tombol buka website / kirim email.

### 4.4 Check-out
1. **Satuan:** buka aset (scan) -> Check-out -> scan lencana atau pilih personel -> isi jatuh tempo, status, lokasi, komentar -> opsi cetak struk -> selesai.
2. **Massal ke satu orang:** buka personel -> Check-out -> scan banyak barcode aset -> selesai.
- Efek: isi `Dipinjam oleh` + `Jatuh Tempo` + `Tanggal Check-out`, tandai `IsCheckedOut`, ubah status/lokasi default (status default check-out dan check-in dapat diatur), tambah riwayat.
- Peringatan bila **servis aset lewat jatuh tempo** saat check-out.
- Tampilkan teks Perjanjian Pinjam di atas area tanda tangan.

### 4.5 Check-in
1. Satuan dari aset.
2. Beberapa aset dari satu orang (dari tab Aset Dipinjam, pilih banyak).
3. Beberapa aset dari banyak orang (scan barcode berurutan di satu layar).
- Efek: kosongkan custodian dan jatuh tempo, set status+lokasi baru, riwayat, opsi cetak struk.

### 4.6 Audit / stocktake
- Satu atau banyak nomor aset (tempel, scan, atau ketik, satu per baris) + tanggal audit + catatan -> buat catatan riwayat "Audit" dan isi `Tanggal Audit` aset.
- Laporan: Checklist Audit (kelompok per Lokasi atau Custodian), Audit Terlambat (belum diaudit N hari, N bebas), Audit Terlambat/Akan Datang.
- Aset yang "Sertakan di Audit" = tidak dicentang tidak muncul.

### 4.7 Servis (Fase 2)
Entri servis per aset: Deskripsi, Tipe (Inspeksi/Perawatan/Perbaikan, bisa tambah), Biaya Tenaga, Biaya Suku Cadang, Pajak, Selesai (tanggal, boleh kosong), Jatuh Tempo Berikutnya, Dikerjakan oleh (personel), Komentar, Lampiran.
- Isi "Selesai" saja = tercatat. Isi "Jatuh Tempo" saja = terjadwal. Isi dua-duanya = selesai dan dijadwalkan ulang.
- `NextServiceDueDate` di aset dihitung dari servis.
- Laporan: Servis Selesai (+biaya), Servis Terjadwal (+biaya), Servis Terlambat.

### 4.8 Keuangan dan depresiasi (Fase 2)
Pengaturan: **Akhir tahun fiskal** (global). Per aset: harga beli, nilai sisa, masa manfaat, metode, tgl mulai pakai.
Metode (dari user guide; **harus diverifikasi** terhadap kode saat decompile):
| Metode | Rumus |
|---|---|
| Garis Lurus | (Harga - Nilai Sisa) / Masa Manfaat per tahun |
| Saldo Menurun 200% | 2 x tarif garis lurus x nilai buku |
| Saldo Menurun 150% | 1,5 x tarif garis lurus x nilai buku |
| Saldo Menurun 20% | 20% x (nilai buku - nilai sisa) per tahun, tahun terakhir = sisa sampai nilai sisa |
| Jumlah Angka Tahun | Masa manfaat n: pecahan n/S, (n-1)/S, ... 1/S, S = n(n+1)/2 |
- Periode awal dan akhir **diprorata per bulan** layanan pada tahun itu.
- Contoh uji dari guide: beli 5500, sisa 500, 5 tahun -> 1000/tahun (garis lurus); SYD 5 tahun -> 5/15, 4/15, 3/15, 2/15, 1/15.
- Daftar tarif bisa ditambah lewat "Nilai Pilihan".
- Laporan: Jadwal Depresiasi (tahunan, bulanan), Ringkasan Keuangan Aset, Daftar Aset + Keuangan, Garansi.

### 4.9 Nilai pilihan (Selection Fields)
Daftar yang bisa diatur admin (tambah, ubah, hapus, urut ulang, sembunyikan):
Status Aset (awal: Digunakan, Disimpan, Dipinjamkan, Dalam Perbaikan), Kondisi (Baru, Baik, Cukup, Buruk), Jabatan, Tipe Servis (Inspeksi, Perawatan, Perbaikan), Status Personel (Aktif, Nonaktif), Metode Depresiasi.
Nilai bertanda sistem tidak boleh dihapus.
Tipe aset awal: Hardware, Software, Electronics, Equipment, Tools, Machinery, Furniture, Miscellaneous (terjemahkan).

### 4.10 Impor
- File CSV (pemisah, qualifier, header baris pertama dapat diatur; tab untuk Unicode).
- Pratinjau beberapa baris, **pemetaan kolom** ke field, impor, ringkasan hasil (baru / diperbarui / gagal).
- Pencocokan update (bila "Update" dicentang): Aset = Nomor Aset; Personel = Nomor Personel **atau** Email; Vendor = Nomor Vendor. Tidak cocok = rekaman baru.
- Boleh sebagian field. Nilai baru di kolom pilihan (Tipe, Kondisi, Status, Vendor) dibuat otomatis.
- Contoh file (dari paket): kolom `AssetType, Barcode, SerialNumber, Model, Condition, AssetName, Brand, Status, Vendor, Notes`. Sediakan template unduhan.

### 4.11 Ekspor
Pilih jenis rekaman (Aset/Personel/Vendor), format (CSV), unduh.

### 4.12 Label barcode
- Cetak dari daftar aset/personel (pilih banyak) atau dari laporan Label.
- Template kertas label (Avery, dll.; lebar, tinggi, kolom, spasi, margin, potret/lanskap, metrik/inci) + template kustom untuk printer roll (mis. Dymo).
- Opsi: tampilkan deskripsi di bawah barcode.
- Keluaran: **PDF** siap cetak. Simbologi barcode: Code 128 (usulan, **verifikasi** apa yang dipakai aslinya).
- Seed label di DB asli: sekitar 2500 baris template (pabrikan x produk). Impor seed ini sebagai data referensi.

### 4.13 Pembaca barcode
Pembaca tipe keyboard wedge = mengetik ke kolom fokus + Enter. Web: kolom scan yang selalu fokus, aturan penanganan Enter. Fase 2: scan kamera.

### 4.14 Pencarian
Pencarian cepat di tiap daftar + pencarian global lintas Aset, Personel, Vendor.

### 4.15 Laporan (daftar dari kode asli)
Daftar Aset (semua, dipinjam, terlambat), Daftar Personel, Daftar Vendor, Riwayat Aset, Label Barcode (aset, personel), Checklist Audit, Audit Terlambat, Audit Terlambat/Akan Datang, Servis Selesai (+biaya), Servis Terjadwal (+biaya), Servis Terlambat, Garansi, Jadwal Depresiasi (tahunan/bulanan), Ringkasan Keuangan Aset, Daftar Aset Keuangan.
Fitur umum: opsi data (filter, pengelompokan, urutan), segarkan, cetak, ekspor PDF/CSV, header/footer + logo perusahaan.

### 4.16 Opsi dan administrasi
Header dan footer laporan, logo, akhir tahun fiskal, status default check-out/check-in, tema tampilan, log sistem (jenis, nilai, user, mesin, waktu), backup/restore (di web: ekspor penuh + pencadangan Supabase), keamanan (peran menggantikan password DB).

Status 2026-12-21: **tema tampilan** SELESAI KODE (terang/gelap/ikuti sistem, cookie per browser, menu profil). **Log sistem** SELESAI KODE (migrasi 0012: pemicu DB untuk aset, personel, vendor, tipe, lokasi, grup, perjanjian, anggota, undangan, pengaturan; halaman admin `/settings/log` dengan filter + hapus log lama; kolom `client` = User-Agent). Belum diuji ke Supabase sungguhan / browser nyata. Belum: backup/ekspor penuh, UI status default check-out/in, zona waktu dari UI.

### 4.17 Pengingat keterlambatan
Asli: buka klien email berisi semua penerima dan daftar barang terlambat. Web: kirim email (Supabase + penyedia SMTP/Resend) atau tampil "salin daftar". Jadwal harian opsional (cron).

---

## 5. Model data (padanan Supabase / PostgreSQL)

Skema asli (30 tabel, dibaca dari skrip SQL tertanam; versi schema 65). Penamaan Postgres baru: `snake_case`, `uuid` PK, `org_id`, `created_at`, `updated_at`.

| Tabel asli | Tabel baru (usulan) | Catatan |
|---|---|---|
| Assets | `assets` | `AssetBarcode` -> `asset_number` (unik per org). `PurchasePrice/ScrapValue/CurrentValue` asli ada versi FLOAT + `_Decimal` -> pakai `numeric(15,2)` saja |
| AssetGroups | `asset_types` | pohon (`parent_id`), `default_account_code`, `default_barcode_assignment`, `field_template_id` |
| Locations | `locations` | pohon, `location_barcode` |
| AssetHistory | `asset_history` | `entry_type` (check_out/check_in/audit/location_change/...), `field_name/old_value/new_value`, `comments`, `personnel_id`, `location_id`, `computer_user_name`, `computer_name` -> ganti `user_id` + `user_agent` |
| Personnel | `personnel` | status via picklist |
| PersonnelGroups | `personnel_groups` | pohon, `cost_center` |
| Vendors | `vendors` | `vendor_number` unik |
| Service | `service_entries` | `service_type_id`, `servicer_personnel_id`, biaya |
| ServiceAgreements | `service_agreements` | `vendor_id`, `expiration_date` |
| LoanAgreements | `loan_agreements` | `name`, `text` (maks 4096) |
| AssetDisposal | `asset_disposals` | alasan, metode, harga jual, biaya (UI belum dikonfirmasi) |
| PickList, PickListValues | `picklists`, `picklist_values` | `sort_value`, `visible`, `system_value`, `default_value_id` |
| FileAttachments | `attachments` + Supabase Storage | asli simpan BLOB di DB; web simpan file di Storage, metadata di tabel. `record_type`, `record_id`, `is_picture` |
| Fields, FieldTemplates, FieldTemplateFields, UDFFieldValues | `custom_fields`, `field_templates`, `field_template_fields`, `custom_field_values` | UDF asli kolom tetap (Int1-3, Text1-5, Memo1-2, Double1-3, DateTime1-3). Web: pakai `jsonb` |
| ImportTemplates, ImportTemplateItems | `import_templates`, `import_template_items` | |
| LABELS | `label_templates` | |
| SystemGrids, SystemGridColumns, UserGrids, UserGridColumns | `grid_views`, `grid_view_columns` | tampilan kolom per user |
| Users | `profiles` (Supabase Auth) | |
| SystemParams | `org_settings` | |
| SystemLog | `system_log` | |
| MRU, MRUValues | `recent_values` | nilai terakhir dipakai per user (opsional) |
| SCHEMAVERSION | (tidak perlu) | pakai migrasi Supabase |

Relasi utama: aset -> tipe, lokasi, vendor, custodian (personel), pemilik (personel/grup), kontrak servis, perjanjian pinjam; riwayat dan servis -> aset (ON DELETE CASCADE, pastikan aturan hapus); lampiran polimorfik (aset, personel, vendor, servis).
Keamanan: **Row Level Security** per `org_id` + peran.

---

**Implementasi:** `supabase/migrations/0001_init.sql` (sudah diuji di Postgres 16, lihat `supabase/tests/`). Penyimpangan dari tabel di atas: pager dibuang; `Department_ID` asli tidak dibawa (maknanya tidak jelas); disposal, field kustom, import template, grid view menyusul; lampiran memakai bucket Storage `org-files` dengan path `{org_id}/...`; operator menulis hanya lewat RPC `checkout_assets`, `checkin_assets`, `add_audit`.

---

## 6. Aturan bisnis ringkas
1. Nomor aset / personel / vendor wajib dan unik.
2. Check-out hanya jika aset belum dipinjam.
3. Check-in wajib mengosongkan custodian dan jatuh tempo.
4. Aset terlambat = jatuh tempo < hari ini dan masih dipinjam.
5. Audit terlambat = tanggal audit lebih lama dari N hari (atau kosong).
6. Hapus personel: tolak jika masih memegang aset, atau tawarkan check-in dulu. (asli: "pastikan semua aset kembali saat karyawan keluar")
7. Hapus aset memicu penghapusan riwayat/servis (asli ON DELETE cascade pada beberapa tabel). Web: **soft delete** + konfirmasi.
8. Mode read-only masih boleh check-in/out bila diizinkan admin.
9. Impor tidak boleh menimpa tanpa centang "Update".

---

## 7. Kebutuhan non-fungsional
- **Performa:** daftar 50.000 aset, pagination server-side, respons < 500 ms di 95% kueri.
- **Skala data:** asli ~1 MB per 7000 rekaman tanpa lampiran. Lampiran di Storage.
- **Keamanan:** Supabase Auth (email+password, opsi MFA), RLS, audit log, HTTPS.
- **Ketersediaan:** cadangan harian Supabase, ekspor penuh oleh admin.
- **Aksesibilitas dan responsif:** desktop utama, tablet/HP layak untuk scan.
- **Lokalisasi:** Bahasa Indonesia default, mata uang Rp (format `1.000.000,00`), tanggal `dd/mm/yyyy`, zona WIB. i18n siap untuk bahasa lain.
- **Observabilitas:** log error, metrik dasar.

---

## 8. Arsitektur (FINAL: TypeScript)

```
Browser  ->  Vercel (Next.js: UI + Route Handlers / Server Actions)
                 '--> Supabase: Postgres + RLS (per org_id), Auth, Storage, cron/Edge
```

| Lapisan | Pilihan |
|---|---|
| Frontend + API | Next.js (App Router) + TypeScript, deploy Vercel |
| UI | Tailwind + shadcn/ui, tabel data TanStack Table (server-side paging) |
| DB | Supabase Postgres, migrasi SQL, RLS per `org_id` dan peran |
| Auth | Supabase Auth, keanggotaan organisasi di tabel `org_members` |
| File | Supabase Storage (foto, lampiran), path `org_id/...` |
| Logika berat | fungsi SQL / RPC (depresiasi, check-out atomik), Server Actions |
| Laporan/PDF | `@react-pdf/renderer` atau HTML cetak; ekspor CSV |
| Barcode | `bwip-js` / `jsbarcode` (Code 128) |
| Scan kamera | `@zxing/browser` (Fase 2) |
| Email | Resend, kirim dari cron harian |
| i18n | `next-intl`, default `id` |

Tabel tambahan multi-tenant: `organizations`, `org_members (user_id, org_id, role)`, `org_invites`. Semua tabel bisnis wajib `org_id`, dan nomor aset/personel/vendor unik **per org**.

---

## 9. Rencana fase

| Fase | Isi | Hasil |
|---|---|---|
| 0 | Setup proyek, skema Supabase, Auth, RLS, CI, Vercel (detail: 9.1) | Repo + DB kosong jalan |
| 1A | Impor/ekspor CSV, pencarian global | Data awal bisa dimasukkan massal dan diunduh |
| 1B | Label barcode A4 (1B-1 selesai), laporan inti, lampiran, kelola picklist | Bisa pakai harian penuh |
| 2A | Depresiasi + keuangan aset | Laporan penyusutan siap pakai (prioritas pengguna) |
| 2B-2H | Servis, email, loan/service agreement, field kustom, kolom kustom, scan kamera, struk | Urutan menyusul |
| 3A | Disposal aset | Aset bisa dilepas + laporan untung/rugi (selesai kode) |
| 3B-3C | Template impor tersimpan, API publik + webhook | Selesai kode (migrasi Firebird dibatalkan) |


### 9.1 Fase 0: checklist (status 2026-12-19)

| Item | Status |
|---|---|
| Setup proyek Next.js + TypeScript + Tailwind | Selesai |
| Skema Supabase `0001_init.sql` (multi-tenant, RPC, storage) | Selesai, lulus smoke test di Postgres 16 (14 kasus gagal-yang-benar) |
| RLS per `org_id` + peran (admin/manager/operator/viewer) | Selesai, diuji di smoke test |
| Auth: login, daftar, callback, onboarding org, kode undangan | Kode selesai, BELUM diuji ke Supabase sungguhan |
| CI GitHub Actions (typecheck, uji depresiasi, build, uji DB) | Selesai (`.github/workflows/ci.yml`), belum jalan di GitHub |
| Konfigurasi Vercel (`vercel.json`, region sin1, env, `/api/health`) | Selesai, belum deploy |
| Panduan setup/deploy (`docs/DEPLOY.md`) | Selesai |
| Uji end-to-end: 2 user, 2 org, tiap peran, URL produksi | **Belum**. Syarat tutup Fase 0, lihat `docs/DEPLOY.md` bagian 5 |
| Seed `label_templates` | Ditunda ke fitur label (Fase 1) |

Fase 0 dianggap selesai bila semua item di atas Selesai dan uji manual bagian 5 DEPLOY.md lulus.

---

## 10. Keputusan dan pertanyaan terbuka

**Sudah diputuskan (2026-12-19):**
1. Multi-tenant: **banyak perusahaan**.
2. Bahasa: **TypeScript** (Next.js). Rust tidak dipakai.
3. Migrasi data Firebird: **tidak ada**, mulai dari nol.
4. Lisensi/nama produk: belum dijawab (lihat 1.4).

5. Prioritas Fase 2: **depresiasi dulu** (2A).

**Masih terbuka:**
1. Urutan 2B-2H setelah depresiasi (saran: servis, lalu email).
2. Nama produk dan domain?
3. Model bisnis: gratis internal, atau langganan per organisasi (butuh paket + pembayaran)?
4. Jumlah user, aset, lokasi per organisasi (perkiraan)?
5. ~~Label ke printer apa?~~ DIJAWAB 2026-12-19: kertas A4 (stiker A4 atau HVS biasa).
6. Format nomor aset (mis. `AST-2026-0001`), otomatis per organisasi?

---

## 11. Batas analisis (penting)
- Fitur dan field berasal dari **user guide**, **skema SQL**, **daftar tipe/laporan di DLL**, bukan dari baca kode logika C#.
- **Belum dibaca:** kode `BLL.dll`/`AssetManager.dll` (rumus depresiasi persis, aturan validasi, format nomor otomatis, simbologi barcode). Keputusan 2026-12-19: tidak decompile; depresiasi diverifikasi dengan contoh dari user guide (lihat `tests/depreciation.test.ts`). Rumus persis versi asli tetap tidak diketahui.
- Arsip rar terpotong: 4 file gagal diekstrak (termasuk `AssetManager.exe` 0 byte, `FirebirdSql.Data.FirebirdClient.dll`, `icuin30.dll`). Tidak mempengaruhi PRD ini.
- `AssetDisposal` ada di DB tetapi tidak ada halaman guide: UI belum dikonfirmasi.
