# point.md - assetmanager.rar

Tanggal: 2026-12-19

## Isi rar
- Bukan source code. Workspace dari tool "Craft Anything 0.6.1" (tool bongkar program Windows lalu bangun ulang).
- Folder utama `assetmanager/`:
  - `craft.json` : request + status project
  - `transcript.json` : riwayat chat builder AI
  - `feed.json` : timeline UI
  - `build-activity.log` : log build
  - `usage.json` : pemakaian token (8200 in, 3935 out, 0 USD)
  - `inbox/build-progress.json` : penanda "no change" 2 turn
  - `capture/README.md` : hasil triage statis exe
  - `investigation.cany/` : `project.toml`, journal 2026-12-19, 1 evidence json

## Target
- `C:\Program Files\Asset Manager 2025 Enterprise\AssetManager.exe`
- PE Windows, x86_64, 64-bit, 159.800 byte, stripped (nama fungsi hilang)
- Compiler: MSVC (dari Rich header)
- Import DLL: ADVAPI32, KERNEL32, SHELL32, USER32, api-ms-win-crt-*
- Entry point: 0x140011b50
- sha256: 18ab7e66f051a7f06316a57ea1287f43600a47ad192c1a694ed4cfa1e36a5294

## Request pengguna (di craft.json)
"buat ini menjadi website yang siap digunakan untuk databasenya pakai supabase dan di deploy di vercel kemudian untuk bahasa pemrogamanya pakai rust"

## Status
- Hasil: GAGAL. Folder `app/` kosong, tidak ada kode website.
- Yang selesai: `core_target_open`, `core_target_triage` saja.
- Ghidra: analisis jalan 0 menit, belum ada decompile.
- Builder panggil tool tidak ada (`native_core_overview_show`) -> error.
- Turn kedua kena batas panjang jawaban, terpotong, tidak tulis file.
- Build berhenti: "two builder turns changed no files in app/".
- Percobaan ulang 01:42 (3x) langsung error sama.

## Catatan
- Rar TIDAK berisi `app/`, `MECHANICS.md`, atau kode Rust.
- Logika asli AssetManager.exe belum dipelajari sama sekali.
- Exe asli tidak ada di rar, hanya jejak triage.

## Langkah lanjut (usulan, belum diputuskan)
1. Putuskan: rebuild dari nol (tanpa exe), atau bongkar exe dulu.
2. Kalau tanpa exe: tentukan fitur asset manager (daftar aset, kategori, lokasi, penyusutan, user).
3. Stack sesuai request: Rust (backend/web), Supabase (DB), Vercel (deploy).
4. Catatan: Vercel tidak native untuk Rust penuh; opsi Rust serverless function atau frontend Rust/WASM.

---

# Update: bongkar AssetManager.exe (statis, tidak dijalankan)

## Temuan utama
- Exe cuma **launcher .NET 8 (apphost)**, bukan program utama.
- Logika asli ada di `AssetManager.dll` (managed .NET), TIDAK ada di exe dan TIDAK di rar.
- String apphost: "This executable is not bound to a managed DLL...", `hostfxr_main`, `DOTNET_ROOT`, "You must install .NET Desktop Runtime".
- Jadi Ghidra/decompile native exe ini percuma: isinya cuma boot runtime, tidak ada rule bisnis.

## Metadata
- File: 159.800 byte, PE32+ GUI x86-64, 7 section, timestamp build 1698758656 (Okt 2023)
- Nama: Asset Manager 2025, ProductVersion 4.3.1007.0, assembly 4.0.1001.0
- Vendor: Kaizen Software Solutions, LLC (Newark, California), ditandatangani DigiCert code signing
- Apphost 8.0.0, commit 5535e31a712343a63f5d7d796cd874e563e5ac14
- Import minim: KERNEL32, USER32 (MessageBoxW), SHELL32 (ShellExecuteW), ADVAPI32 (registry, event log)
- Manifest: asInvoker, DPI aware, Common-Controls 6

## Artinya
- Ini software komersial pihak ketiga, bukan buatan sendiri.
- Untuk tahu fitur asli: butuh `AssetManager.dll` + DLL lain di folder instalasi (`C:\Program Files\Asset Manager 2025 Enterprise\`), terutama yang bernama AssetManager*.dll, file `.deps.json`, `.runtimeconfig.json`, config DB.
- .NET DLL mudah dibaca (ilspy/dnSpy), lebih jelas dari native.

## Minta ke pengguna
1. Zip seluruh folder `Asset Manager 2025 Enterprise` (atau minimal semua `.dll`, `.json`, `.config`).
2. Atau skip bongkar: tulis daftar fitur yang diinginkan, aku buat dari nol (Rust + Supabase + Vercel).

---

# Update 2: bongkar Asset_Manager_2025_Enterprise.rar (folder instalasi)

## Isi rar (70 file, 114 MB terekstrak; 4 file gagal ekstrak karena rar terpotong: AssetManager.exe 0 byte, FirebirdSql.Data.FirebirdClient.dll, icuin30.dll, +1)
- Kode: `AssetManager.dll` (UI/presenter), `BLL.dll`, `DAL.dll`, `KZCommon.v3.dll`, `MyGeneration.dOOdads.dll` + file `.pdb`
- UI: DevExpress v23.2, Krypton Toolkit (WinForms, .NET 8)
- DB: Firebird 2.1.7 embedded / server (port 3050), `fbclient.dll`, `gbak.exe`, `gfix.exe`
- Dokumen: `AssetManagerUserGuide.chm`, `AssetImportSample.csv`, `license*.rtf`

## Temuan
- Skema DB tertanam di `DAL.dll` sebagai resource SQL (base + 65 update). 30 tabel awal: Assets, AssetGroups (tipe aset), Locations, Personnel, PersonnelGroups, Vendors, AssetHistory, Service, ServiceAgreements, LoanAgreements, AssetDisposal, PickList/PickListValues, FileAttachments, Fields/FieldTemplates/UDFFieldValues, ImportTemplates, LABELS, SystemGrids/UserGrids, Users, SystemParams, SystemLog, MRU.
- Update menambah: LoanAgreements, kolom depresiasi (RecoveryPeriod, DepreciationMethod_ID), IncludeInAudit, NextServiceDueDate, Personnel.Status_ID, kolom decimal harga.
- Fitur dari user guide: aset, personel, vendor, check-in/out (satuan dan massal), audit stocktake, servis, depresiasi 5 metode, import/export CSV, label barcode (Avery + kustom), laporan, perjanjian pinjam, password DB + read-only, email overdue.
- Laporan (dari kelas di DLL): Asset list, Personnel list, Vendor list, Asset history, Barcode, Audit checklist/overdue, Servis selesai/terjadwal/terlambat, Garansi, Depresiasi (tahunan/bulanan), Ringkasan keuangan.

## Hasil
- `PRD-AssetManager-Web.md` (Bahasa Indonesia, draft 1): tujuan, peran, ruang lingkup 3 fase, fitur detail, model data, aturan bisnis, non-fungsional, arsitektur, pertanyaan terbuka.

## Belum dilakukan
- Kode logika BLL/AssetManager.dll belum didecompile (rumus depresiasi, format nomor otomatis, simbologi barcode).
- Belum ada skema Postgres, belum ada kode.

---

# Update 3: keputusan pengguna (2026-12-19)
- Banyak perusahaan (multi-tenant, `org_id` + RLS, user bisa di banyak organisasi).
- Bahasa: TypeScript (Next.js), BUKAN Rust.
- Tidak ada migrasi data Firebird, mulai dari nol.
- Pertanyaan Fase 2 belum dijawab (pengguna tanya maksudnya; dijelaskan: servis, depresiasi, email pengingat).
- PRD diupdate jadi draft 2: bagian 2, 3, 8 (arsitektur TS), 10.

---

# Update 4: prioritas Fase 2
- Pengguna jawab "2" = depresiasi duluan (asumsi, belum dikonfirmasi eksplisit).
- PRD: 3.2 diurut ulang (2A depresiasi), tabel fase 9 diupdate, bagian 10 diupdate.
- Syarat sebelum bangun 2A: verifikasi rumus depresiasi dari kode (BLL.dll / AssetManager.dll) karena PRD baru ambil dari user guide. Alat ILSpy tidak bisa dipasang di sandbox (nuget diblokir), jadi decompile dilakukan di PC pengguna atau cukup uji dengan contoh guide (5500/500/5 tahun -> 1000 per tahun).

---

# Update 5: opsi 1 dipilih + skema Supabase selesai
- Pengguna jawab "1" = verifikasi depresiasi pakai contoh guide (tanpa decompile). Contoh uji: beli 5500, sisa 500, 5 tahun -> 1000/tahun; SYD 5/15..1/15.
- Dibuat `supabase/migrations/0001_init.sql` (multi-tenant, RLS, RPC). Diuji di PostgreSQL 16 lokal dengan stub Supabase: 10 kelompok uji lulus.
- Isi: organizations, org_members (peran admin/manager/operator/viewer), org_invites, profiles; org_settings + penomoran otomatis per org (AST-00001, P-00001, V-00001, prefix bisa diubah); picklists + seed Indonesia; asset_types, locations, vendors, personnel_groups, personnel, loan_agreements, service_agreements, assets (kolom keuangan + depresiasi sudah ada), asset_history, service_entries, attachments, system_log, label_templates (kosong, seed menyusul).
- RPC: create_organization, accept_invite, checkout_assets, checkin_assets, add_audit. Semua atomik, cek peran.
- Pengaman: FK komposit (org_id,id) cegah referensi lintas tenant; admin terakhir tidak bisa dihapus/diturunkan; nilai sistem tidak bisa dihapus; personel pemegang aset tidak bisa dihapus; riwayat otomatis saat lokasi/status diubah langsung.
- Storage: bucket privat `org-files`, policy per org lewat path.
- Uji: `supabase/tests/` (stub + smoke + README).
- Belum: fungsi depresiasi (2A), seed label_templates, Next.js, UI.
- Catatan: asumsi "2" = depresiasi sudah dikonfirmasi implisit lewat jawaban "1" (opsi verifikasi).

---

# Update 6: lanjut build (Next.js UI + depresiasi 2A) - 2026-12-19
Ini lanjutan step 1 (skema Supabase). Sekarang ada aplikasi Next.js jalan + dokumen desain.

## Keputusan
- UI mengikuti zip `e_catalog_elektronik` (ElectroPulse): shell bento, navy #11224D + lime #E2F952, menu pil morphing, Plus Jakarta Sans. Hanya bahasa visual yang dipakai; isi katalog elektronik dan data contoh dibuang. Detail di `design.md`.
- Depresiasi dibuat sebagai fungsi TypeScript murni (`src/lib/depreciation.ts`), bukan SQL, supaya bisa diuji tanpa Postgres. Uji lulus: `node --experimental-strip-types tests/depreciation.test.ts`.
- Asumsi depresiasi (VERIFIKASI nanti): bulan mulai pakai dihitung penuh; tahun aset = 12 bulan dari bulan mulai, dipecah bulanan lalu dijumlah per tahun fiskal; selain garis lurus masa manfaat dibulatkan ke atas ke tahun bulat; saldo menurun 200/150% tidak lewat nilai sisa dan tanpa pindah ke garis lurus; 20% = 20% x (nilai buku - sisa), tahun terakhir habiskan sisa; hitung dalam sen.
- Contoh guide lulus: 5500/500/5 th garis lurus = 1000/tahun; mulai Juli = 500,1000x4,500; SYD = 5/15..1/15.

## File yang dibuat (folder `assetmanager-web/`)
- Konfigurasi: `package.json`, `tsconfig.json`, `next.config.mjs`, `tailwind.config.ts`, `postcss.config.mjs`, `.env.example`, `.gitignore`.
- `design.md`, `README.md`, `docs/PRD-AssetManager-Web.md`.
- `supabase/migrations/0001_init.sql` (tidak berubah), `supabase/tests/` (stub, smoke).
- `src/middleware.ts` (sesi Supabase + redirect ke /login), `src/lib/supabase/server.ts`.
- `src/lib/ctx.ts` (getCtx: user, org aktif lewat cookie `org_id`, peran, hak; helper `picklist`, `lookup`), `format.ts`, `go.ts` (redirect ?err/?ok), `depreciation.ts`.
- `src/components/`: `ui.tsx`, `Shell.tsx`, `NavTabs.tsx`.
- Halaman: `/login` (masuk + daftar), `/auth/callback`, `/onboarding` (buat org / kode undangan), `/` beranda, `/assets` (+new, [id], [id]/edit), `/personnel` (+new, [id]), `/vendors` (+new, [id]), `/circulation` (check-out/in massal lewat nomor aset), `/audit` (stocktake + daftar terlambat), `/depreciation`, `/master` (tipe aset, lokasi, grup personel), `/settings` (anggota, peran, undangan, tahun fiskal, prefix, header/footer).

## Perilaku penting
- Penulisan data oleh admin/manager lewat tabel langsung (RLS); operator hanya RPC `checkout_assets`, `checkin_assets`, `add_audit`; viewer baca saja. UI menyembunyikan tombol sesuai peran, RLS tetap penjaga utama.
- Hapus aset/personel/vendor = soft delete (`deleted_at`). Aset yang dipinjam tidak bisa dihapus; personel pemegang aset ditolak trigger DB.
- Nomor aset/personel/vendor kosong = otomatis (kirim string kosong ke trigger).
- Gabung data (tipe, lokasi, picklist, personel) dilakukan manual di server (`lookup`), tanpa embed relasi komposit PostgREST.

## Status uji
- `tsc --noEmit` bersih, `next build` sukses (20 rute) dengan env dummy.
- BELUM diuji ke Supabase sungguhan (tidak ada akses jaringan ke proyek Supabase di sandbox, dan tidak ada Postgres lokal di sesi ini). Alur login, RLS, RPC dari UI perlu dicoba manual.
- Kemungkinan perlu penyesuaian: nama kolom/pesan error RPC, redirect URL Auth Supabase, konfirmasi email.

## Cara lanjut di akun lain
1. Unduh `assetmanager-web.zip` + `point.md` ini, ekstrak.
2. Baca `point.md`, `design.md`, `docs/PRD-AssetManager-Web.md`.
3. `npm install`, isi `.env.local`, jalankan migrasi 0001 di Supabase, `npm run dev`.

## Belum dikerjakan (urutan usulan)
1. Uji end-to-end ke Supabase (dua user, dua org, tiap peran).
2. Impor CSV (+ template unduhan) dan ekspor CSV.
3. Label barcode PDF (Code 128, `bwip-js`/`jsbarcode`; seed `label_templates` masih kosong).
4. Laporan inti + cetak/PDF (daftar aset, dipinjam, terlambat, riwayat, checklist audit, garansi, ringkasan keuangan).
5. Foto dan lampiran (bucket `org-files`, path `{org_id}/...`).
6. Pencarian global lintas aset/personel/vendor.
7. 2B servis, 2C email pengingat (Resend + cron), 2D-2H sisanya.
8. Hapus/ubah nilai picklist dari UI (saat ini hanya lewat SQL), pohon tipe/lokasi tampil bertingkat, ubah nama master.
9. Perbaiki tampilan di layar kecil (uji 320/375/768 px).
10. Pertanyaan terbuka PRD bagian 10: nama produk, model bisnis, format nomor aset, printer label.


---

# Update 7: Fase 0 dilengkapi (2026-12-19)
Cek: point.md dan PRD di zip sama dengan upload. Fase 0 di PRD belum lengkap: CI, konfigurasi Vercel, panduan deploy, uji otomatis DB belum ada, uji ke Supabase sungguhan belum.

## Dibuat
- `supabase/tests/run.sh` (+ `npm run test:db`): stub + migrasi (ON_ERROR_STOP) + smoke; lulus bila jumlah `ERROR:` == jumlah baris "harus gagal" (14 == 14).
- `.github/workflows/ci.yml`: job web (typecheck, `npm test`, build) + job db (Postgres 16).
- `vercel.json` (region sin1), `supabase/config.toml` (CLI lokal), `src/app/api/health/route.ts` (terbuka di middleware), `docs/DEPLOY.md` (setup Supabase, Vercel, checklist uji manual).
- `package.json`: script `test`, `test:db`, `engines node>=22`.
- PRD: tambah bagian 9.1 checklist Fase 0; bagian 11 diperbarui (tidak decompile).

## Status uji (sandbox)
- Postgres 16 asli terpasang di sandbox: migrasi + smoke lulus (OK).
- `npm test` lulus, `tsc --noEmit` bersih, `next build` sukses (+ rute /api/health).
- BELUM: CI belum jalan di GitHub; deploy Vercel belum; uji E2E ke Supabase sungguhan belum (butuh proyek Supabase pengguna).

## Sisa Fase 0 (sebelum Fase 1)
1. Pengguna: buat proyek Supabase, jalankan migrasi, isi env, deploy Vercel.
2. Jalankan checklist uji manual `docs/DEPLOY.md` bagian 5, laporkan error (kolom, pesan RPC, redirect auth, konfirmasi email).
3. Setelah lulus: Fase 1, urutan di "Belum dikerjakan" (update 6): impor/ekspor CSV, label barcode, laporan, lampiran, pencarian global.

---

# Update 8: Fase 1 dipecah 1A + 1B, 1A selesai kode (2026-12-19)
Keputusan pengguna: Fase 1 dipecah. 1A = impor/ekspor CSV + pencarian global. 1B = label barcode, laporan, lampiran, kelola picklist.

## Dibuat (1A)
- `src/lib/csv.ts`: parse (kutip, `,` `;` tab, BOM, CRLF), tulis (BOM, CRLF), pengaman rumus Excel (awalan `'` untuk `= + @ -`, dilepas lagi saat impor), parse angka (`1.500.000,50` / `1500000.50` / `Rp`), tanggal (`yyyy-mm-dd`, `dd/mm/yyyy`), Ya/Tidak.
- `src/lib/import.ts`: spesifikasi kolom aset/personel/vendor (judul kolom Indonesia, sama dengan hasil ekspor), `buildRows` murni (tanpa DB): validasi per baris, referensi lewat NAMA (tipe, lokasi, vendor, status, kondisi, metode, jabatan, grup; tak peka huruf besar; ambigu = error), nomor dobel, batas 2000 baris.
- `src/lib/refs.ts`: `fetchAll` (lewati batas 1000 baris PostgREST), `loadRefs`.
- `/export/[kind]` (aset ikut filter q/type/loc/f; personel/vendor ikut q; maks 50.000 baris), `/import/template/[kind]`, `/import` (+ `actions.ts`, `ImportForm.tsx`): mode "Periksa dulu" / "Impor sekarang", semua-atau-tidak-sama-sekali (satu insert), cek nomor yang sudah ada di DB, file UTF-8 atau fallback Windows-1252, maks 2 MB. Hanya admin/manager.
- `/search` + kolom cari di header: aset/personel/vendor sekaligus; kalau nomor cocok persis satu, langsung buka (untuk scanner keyboard wedge).
- Tombol Ekspor CSV / Impor di daftar aset, personel, vendor.
- `tsconfig`: `allowImportingTsExtensions` (supaya lib bisa diuji node tanpa build).
- Tes: `tests/csv.test.ts`, `tests/import.test.ts` (masuk `npm test`); smoke SQL bagian 9b (insert massal, nomor kosong otomatis berurutan).

## Bug ditemukan + diperbaiki
- `supabase/tests/run.sh` versi Update 7 membaca `/tmp/smoke.out` lama kalau file itu milik user lain, jadi bisa lulus palsu. Sekarang `mktemp`. Setelah perbaikan: 14 error diharapkan = 14 didapat, OK.

## Status uji (sandbox)
- `npm test` lulus (depresiasi, csv, import), `tsc --noEmit` bersih, `next build` sukses, uji DB Postgres 16 lulus.
- BELUM: impor/ekspor/pencarian belum dicoba ke Supabase sungguhan (PostgREST, RLS dari UI). Uji manual: impor template, ekspor lalu impor ulang di org lain, cari nomor aset persis.

## Berikutnya (1B)
1. Label barcode PDF (Code 128; seed `label_templates`; printer Dymo atau A4 Avery belum diputuskan).
2. Laporan inti + cetak/PDF (daftar aset, dipinjam, terlambat, riwayat, checklist audit, garansi, ringkasan keuangan).
3. Foto + lampiran (bucket `org-files`, path `{org_id}/...`).
4. Kelola picklist dari UI (tambah/ubah/sembunyikan nilai).

---

# Update 9: label barcode A4 (1B-1) - 2026-12-19
Keputusan pengguna: label dicetak di **kertas A4**. (Pertanyaan terbuka PRD no. 5 terjawab.)

## Dibuat
- `src/lib/labelLayout.ts` (murni, aman di klien): 6 preset A4, grid dipusatkan di halaman: 65/lembar 5x13 38,1x21,2; 24/lembar 3x8 63,5x33,9; 21/lembar 3x7 63,5x38,1; 14/lembar 2x7 99,1x38,1; 8/lembar 2x4 99,1x67,7; HVS biasa 12/lembar 2x6 90x40 (garis potong otomatis). Ukuran meniru kertas stiker umum (mirip Avery L7160/L7159/L7651/L7163/L7165; margin hitungan L7160 15,15/7,25 mm cocok spek). `plan()` = posisi tiap label, pindah halaman, mulai dari posisi ke-N.
- `src/lib/label.ts` (server): `renderLabels` pakai `bwip-js` (hanya hitung lebar bar Code 128) + `pdf-lib` (gambar bar vektor, font Helvetica). Isi label: organisasi (opsional), nama aset (opsional), barcode, nomor. Nama/organisasi dibuang otomatis kalau label terlalu pendek (barcode min 6 mm). Error jelas kalau nomor terlalu panjang untuk label (modul < 0,17 mm). Teks non-Latin jadi `?` (font standar PDF).
- `POST /labels/pdf`: sumber = daftar nomor (tempel/scan), satu tipe (+turunan), atau satu lokasi (+turunan). Salinan 1-50, maks 2000 label/PDF. Nomor tak ketemu = pesan 422 berisi daftar.
- `/labels` + `LabelForm.tsx`: pratinjau PDF (iframe di layar lebar; tombol Buka/Unduh), kalibrasi X/Y (mm), garis kotak, saran cetak (A4, skala 100%).
- Tombol "Cetak label" di detail aset (`/labels?nomor=...`) dan "Label" di daftar aset (ikut filter tipe/lokasi).
- Dependensi baru: `bwip-js@4`, `pdf-lib@1`; `src/types/bwip-js.d.ts`.
- `tests/label.test.ts` (masuk `npm test`): preset muat A4 + terpusat, urutan baris, pindah halaman, posisi awal, kalibrasi, jumlah halaman PDF, error label sempit.

## Verifikasi nyata (sandbox)
- PDF dirender ke PNG 300 dpi lalu dipindai `zbarimg`: semua nomor terbaca benar di preset 24, 65, dan 14.
- `tsc` bersih, `next build` sukses (+ /labels, /labels/pdf), `npm test` lulus.
- BELUM: cetak fisik ke stiker A4 sungguhan (cek geseran; pakai kalibrasi), route `/labels/pdf` belum dijalankan ke Supabase sungguhan, tabel `label_templates` belum dipakai (preset ada di kode; tabel disiapkan untuk template kustom per organisasi nanti).

## Berikutnya (1B-2)
1. Laporan inti + cetak/PDF (daftar aset, dipinjam, terlambat, riwayat, checklist audit, garansi, ringkasan keuangan).
2. Foto + lampiran (bucket `org-files`, path `{org_id}/...`).
3. Kelola picklist dari UI.

---

# Update 10: foto + lampiran (1B-2a) - 2026-12-19
Urutan pilihan pengguna: lampiran dulu, baru laporan. Lampiran selesai.

## Dibuat
- `src/lib/attach.ts` (murni): batas 4 MB (batas body Vercel), maks 20 file per data; ekstensi diizinkan jpg/jpeg/png/webp/gif/pdf/doc(x)/xls(x)/ppt(x)/txt/csv; SVG/HTML/exe DITOLAK (XSS); `safeName` (buang path, aksen, karakter aneh, ekstensi jadi huruf kecil); `sniffOk` cek byte awal (jpg/png/gif/webp/pdf/zip-office/ole) supaya ekstensi tak bohong; `storagePath` = `{org_id}/{type}/{record_id}/{uuid}-{nama}` (cocok CHECK `path_org(storage_path)=org_id`).
- `src/app/(app)/attachments/actions.ts`: `uploadAttachment(fd)` (admin/manager; cek record ada di org; cek batas jumlah; upload ke bucket `org-files`; insert baris `attachments`; kalau insert gagal objek dihapus lagi), `deleteAttachment(id, back)` (hapus baris lalu objek). `back` hanya path internal.
- `src/app/(app)/files/[id]/route.ts`: cek lewat RLS, redirect ke signed URL 60 dtk; `?dl=1` = unduh. Dipakai juga sebagai `src` gambar.
- `src/components/Attachments.tsx` (grid foto + daftar dokumen + hapus), `UploadForm.tsx` (klien; foto > 1,5 MB diperkecil ke maks 1600 px JPEG di browser).
- Dipasang di detail aset, personel, vendor. `record_type` 'service' sudah didukung lib (UI menunggu fase servis 2B).
- `next.config.mjs`: `experimental.serverActions.bodySizeLimit = "5mb"`.
- Tes: `tests/attach.test.ts` (masuk `npm test`); smoke SQL bagian 9c (path org lain ditolak, record_type tak sah ditolak, org lain tak bisa lihat/insert/hapus). Total error diharapkan DB = 17.

## Status uji (sandbox)
- `npm test` lulus, `tsc --noEmit` bersih, `next build` sukses (+ /files/[id]), uji DB Postgres 16 lulus (17=17).
- BELUM: policy `storage.objects` tidak diuji (stub tidak punya storage); upload/unduh/hapus nyata ke Supabase belum dicoba; foto HP besar -> kompres belum dicoba di browser.
- Batasan: file > 4 MB ditolak (batas Vercel). Kalau perlu lebih besar nanti: signed upload URL langsung dari browser.
- Lampiran tidak ikut terhapus saat aset di-soft-delete (sengaja). Hapus org = baris cascade, objek storage tidak (yatim; bersihkan nanti).

## Berikutnya
1. Laporan inti + cetak/PDF (daftar aset, dipinjam, terlambat, riwayat, checklist audit, garansi, ringkasan keuangan).
2. Kelola picklist dari UI.

---

# Update 11: laporan inti + cetak/PDF (1B-2b) - 2026-12-19
Lampiran dulu (update 10), lalu laporan. Laporan selesai kode.

## Dibuat
- `src/lib/reports.ts` (murni): 7 laporan: `assets` daftar aset, `loaned` dipinjam, `overdue` terlambat (hari terlambat), `warranty` garansi (param `days`, `expired`), `audit` checklist per lokasi (kotak centang; param `late` = belum diaudit > N hari; tanpa lokasi di akhir), `history` riwayat (rentang `from`/`to` WIB, filter `entry`), `finance` ringkasan per tipe (harga beli, nilai pasar, nilai sisa, akumulasi susut lewat mesin depresiasi, nilai buku). `parseParams` buang nilai buruk (uuid/tanggal/angka/jenis). Uang dijumlah dalam sen. `reportRows` = CSV mentah (angka + tanggal ISO).
- `src/lib/reportData.ts`: ambil data (tabel kecil dimuat penuh, bukan `.in` ribuan id), filter tipe/lokasi termasuk turunan (`subtree`), batas 20.000 baris, riwayat di-batch 100 id.
- Halaman: `/reports` (indeks), `/reports/[kind]` (saringan + pratinjau maks 500 baris), `/reports/[kind]/csv`, `/print/[kind]` (tanpa menu, A4 landscape, header tabel berulang, header/footer dari org_settings, tombol "Cetak / simpan PDF").
- PDF = lewat dialog cetak browser (Simpan sebagai PDF); BUKAN PDF buatan server. Alasan: tabel lebar + teks non-Latin aman, tanpa kode tambahan.
- Tab menu "Laporan". `docs/DEPLOY.md` bagian 6: checklist uji manual 1B.
- Tes: `tests/reports.test.ts` (masuk `npm test`).

## Bug ditemukan + diperbaiki
- Checklist audit: aset tanpa lokasi tampil PALING AWAL (`"~"` di localeCompare urut paling awal). Sekarang eksplisit di akhir.

## Asumsi (verifikasi)
- Nilai buku = harga beli - akumulasi susut per hari ini; aset tanpa data depresiasi lengkap dihitung belum menyusut (dicatat di subjudul laporan).
- Riwayat difilter tipe/lokasi memakai tipe/lokasi aset SEKARANG, bukan saat kejadian.
- Aset yang sudah dihapus (soft delete) tidak masuk laporan; riwayatnya tampil "(aset dihapus)".

## Status uji (sandbox)
- `npm test` lulus (+ reports), `tsc` bersih, `next build` sukses (+ /reports, /reports/[kind], csv, /print/[kind]), DB 17=17.
- BELUM: `loadReport` belum jalan ke Supabase sungguhan (query PostgREST, urutan, batas 1000); tampilan cetak belum dilihat di browser (render sel, page-break, header berulang); halaman layar kecil.

## Berikutnya
1. Kelola picklist dari UI (tambah/ubah/sembunyikan nilai) = sisa 1B.
2. Uji E2E ke Supabase sungguhan (checklist DEPLOY bagian 5 + 6).
3. Pencarian lanjutan, 2B servis, 2C email pengingat, responsif layar kecil.

---

# Update 12: kelola picklist dari UI (1B-3) - 2026-12-19 -> FASE 1B SELESAI KODE
## Dibuat
- `src/lib/picklists.ts` (murni): 6 daftar + kolom pemakai (`LISTS.uses`), `cleanText` (rapikan spasi, maks 60, tolak duplikat tak peka huruf besar, ganti nama diri sendiri boleh), `nextSort`, `canHide`/`canDelete`.
- `/master/picklists` (admin/manager tulis; lainnya baca): tambah, ganti nama + urutan, sembunyikan/tampilkan, hapus. Link dari `/master` ("Daftar pilihan").
- Aturan: nilai Sistem (`is_system`: status personel, metode depresiasi) boleh ganti nama/urutan, TIDAK boleh disembunyikan/dihapus. Hapus hanya bila tak dipakai (cek aset, personel, servis, default di org_settings); kalau dipakai -> pesan "sembunyikan saja" (FK DB akan menjadikan kolom kosong, jadi dicegah di app).
- Bug dicegah: nilai tersembunyi tadinya hilang dari form Ubah, sehingga simpan mengosongkan status/kondisi/metode/jabatan. Sekarang `picklist(s, org, key, keep)` tetap memuat nilai yang sedang dipakai data itu, diberi label "(disembunyikan)". Dipasang di edit aset dan detail personel.
- Tes: `tests/picklists.test.ts` (masuk `npm test`); smoke SQL 9d (admin ubah/sembunyikan, operator tambah ditolak + ubah 0 baris, org lain 0 baris). Total error DB diharapkan = 18.

## Status uji (sandbox)
- `npm test` lulus (8 file), `tsc` bersih, `next build` sukses (+ /master/picklists), DB 18=18.
- BELUM: halaman picklist belum dicoba ke Supabase sungguhan; semua "BELUM" update 10 dan 11 masih berlaku.
- Belum ada: pohon tipe/lokasi bertingkat, ubah nama master (tipe/lokasi/grup), seed `label_templates`.

## Berikutnya
1. UJI E2E ke Supabase sungguhan (DEPLOY bagian 5 + 6): ini gerbang sebelum fitur baru. Banyak kode belum pernah kena PostgREST/Storage asli.
2. Master: ubah nama + tampilan bertingkat.
3. Fase 2: 2B servis (tabel + `attachments` type 'service' siap), 2C email pengingat (Resend + cron), 2D-2H.
4. Responsif layar kecil (320/375/768).
5. Pertanyaan terbuka PRD bagian 10: nama produk, model bisnis, format nomor aset.

---

# Update 13: Fase 2B servis - 2026-12-19 (selesai kode)
## Dibuat
- `supabase/migrations/0002_service.sql` (JALANKAN setelah 0001): kolom `service_entries.due_on`; CHECK entri harus punya `completed_on` ATAU `due_on`; CHECK biaya >= 0; indeks terbuka/selesai; fungsi `recalc_next_service` + trigger `service_entries_next_due` (security definer) mengisi `assets.next_service_due_on` = terdekat dari {`due_on` semua entri terbuka, `next_due_on` entri selesai TERBARU}. Entri tanpa `completed_on` = terjadwal (terlambat bila `due_on` < hari ini).
- `supabase/tests/run.sh` kini menjalankan SEMUA `migrations/*.sql` berurutan. Smoke 9e (jatuh tempo otomatis 10/30/90/60/null, CHECK, operator ditolak, org lain 0). DB diharapkan = 21 error.
- `src/lib/service.ts` (murni, cermin trigger): `stateOf`, `totalCost` (sen), `nextDue`, `checkInput`. `tests/service.test.ts`.
- Aksi `(app)/service/actions.ts`: `addService`, `completeService` (hanya entri terbuka), `deleteService` (admin/manager).
- UI: `ServicePanel` di detail aset (daftar, tambah, tandai selesai, hapus, total biaya selesai, jatuh tempo berikutnya); baris "Servis berikutnya" di kartu Data; halaman `/service` (terlambat + 30 hari ke depan, tab menu "Servis").
- Check-out: kalau aset servis terlambat -> tetap berhasil + pesan PERINGATAN (PRD 4.4).
- Laporan baru (total 10): `service_done` (rentang tanggal selesai, + biaya), `service_planned`, `service_overdue` (hari terlambat). Dukungan tipe/lokasi seperti laporan lain.
- `docs/DEPLOY.md` bagian 7 (uji manual 2B), PRD 2B ditandai.

## Catatan
- Lampiran per entri servis BELUM ada di UI (lib/DB sudah dukung `record_type='service'`).
- Ubah entri servis (edit) belum ada: hapus lalu buat ulang. Selesaikan = tombol "Tandai selesai".
- Servis tidak dicatat ke `asset_history` (CHECK `entry_type` tidak punya 'service').
- Kontrak servis (`service_agreements`) = 2D, belum.

## Status uji (sandbox)
- `npm test` lulus (9 file), `tsc` bersih, `next build` sukses (+ /service), DB 21=21.
- BELUM: semua alur servis belum dicoba ke Supabase sungguhan; tampilan panel di layar kecil.
- Bug uji ditemukan: ekspektasi tes saya salah hitung (bukan bug kode).

## Berikutnya
1. UJI E2E Supabase sungguhan (DEPLOY 5, 6, 7) - sudah menumpuk, sebaiknya sebelum fitur baru.
2. 2C email pengingat (Resend + Vercel cron): pinjaman terlambat, servis jatuh tempo, garansi.
3. Edit entri servis, lampiran per servis, master bertingkat + ubah nama, responsif layar kecil.
4. 2D-2H.

---

# Update 14: Fase 2C pengingat email - 2026-12-19 (selesai kode)
## Keputusan desain
- Penyedia email: Resend (HTTP `fetch`, tanpa dependensi baru). Jadwal: Vercel Cron harian 01:00 UTC (08:00 WIB), cocok paket Hobby.
- Dua jenis email: (1) PEMINJAM = satu email per peminjam, semua asetnya yang terlambat (`due_date` < hari ini zona org), diulang tiap N hari (default 7), pakai `personnel.email`; (2) STAF (admin + manager) = ringkasan harian: pinjaman terlambat, servis terlambat + X hari ke depan (default 7), garansi berakhir Y hari (default 30). Staf tidak dikirim bila kosong, maks 1/hari/penerima.
- Pengingat default MATI per org (`enabled=false`); admin aktifkan di `/settings/reminders`.
- Anti-ganda: tabel `reminder_log` unik (org, kind, penerima, tanggal). Alur: klaim (insert) -> kirim -> gagal = hapus klaim (dicoba lagi besok). Jendela ulang peminjam dicek dari log.
- Batas per jalan: 300 email / 45 detik (sisanya jalan berikut).

## Dibuat
- `supabase/migrations/0003_reminders.sql` (JALANKAN setelah 0002): `reminder_settings` (RLS: anggota baca, admin tulis), `reminder_log` (admin baca saja, tulis hanya service_role, hak tulis authenticated dicabut), fungsi `reminder_staff_emails(org)` (security definer, baca `auth.users`, HANYA service_role).
- `src/lib/reminders.ts` (murni): tanggal/zona, `planBorrowers` (gabung email sama, tanpa email -> dilewati, peminjam hilang dihitung), `planStaff`, `renderBorrower`/`renderStaff` (HTML di-escape, subjek satu baris, maks 50 baris + "dan N lainnya"), `parsePrefsForm`.
- `src/lib/mail.ts` (Resend, timeout 10 dtk), `src/lib/supabase/admin.ts` (klien service_role), `src/lib/reminderRun.ts` (`runReminders`, `sendTestMail`, `loadOrgData`; menerima `db` injeksi untuk uji).
- `src/app/api/cron/reminders/route.ts`: GET, `Authorization: Bearer $CRON_SECRET` (timing-safe; tanpa env = 503, salah = 401). Terbuka di middleware hanya path ini. `maxDuration=60`.
- `/settings/reminders` (admin ubah; manager baca; operator/viewer dialihkan): form, status env (siap/belum), tombol "Kirim email uji ke saya" (tidak dicatat di log), 15 log terakhir. Tombol "Pengingat email" di `/settings`.
- `vercel.json`: `crons`. `.env.example`: `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `MAIL_FROM`, `CRON_SECRET`. `docs/DEPLOY.md` bagian 8 (setup + uji manual). PRD 2C ditandai.
- Tes: `tests/reminders.test.ts` (murni), `tests/reminderRun.test.ts` (DB palsu in-memory + fetch palsu: dedupe hari sama, jendela ulang 7 hari, rollback saat Resend gagal, batas email, isolasi org, org nonaktif, env kosong). Smoke SQL 9f; stub tambah role `service_role`. Total error DB diharapkan = 30.

## Bug ditemukan + diperbaiki saat uji
- Nama org berisi baris baru tembus ke footer teks email (injeksi baris). Sekarang semua teks ke email lewat `oneLine`/`cleanSubject`.
- Migrasi 0003 awalnya tanpa `grant` ke `authenticated` -> "permission denied" (0001 memakai grant eksplisit). Ditambah grant eksplisit; `reminder_log` hanya select untuk authenticated.
- Uji mutasi: merusak jendela ulang dan penanganan 23505 -> tes gagal (tes tidak hampa).

## Status uji (sandbox)
- `npm test` lulus (11 file), `tsc --noEmit` bersih, `next build` sukses (+ /api/cron/reminders, /settings/reminders), DB Postgres 16: 30=30 OK.
- BELUM: tidak ada Supabase/Resend sungguhan di sandbox. Belum dicoba: query PostgREST runner (`.not("due_on","is",null)`, `.gt`, rpc), pengiriman Resend asli (domain terverifikasi), Vercel Cron asli, tampilan email di klien (Gmail/Outlook).
- Catatan: tanpa domain terverifikasi Resend hanya bisa kirim ke email pemilik akun Resend.

## Batasan / belum
- Tidak ada tautan berhenti-berlangganan (email transaksional ke peminjam; matikan per org lewat pengaturan). Belum ada pengaturan per personel.
- Zona waktu pakai `org_settings.timezone` (default Asia/Jakarta), belum ada UI ubah zona.
- Cron tak ada antrean: kalau >300 email, sisanya menunggu esok hari.

## Berikutnya
1. UJI E2E ke Supabase sungguhan (DEPLOY 5, 6, 7, 8): sudah menumpuk, gerbang sebelum fitur baru.
2. 2D perjanjian pinjam + kontrak servis, 2E field kustom, 2F kolom kustom, 2G scan kamera, 2H struk.
3. Edit entri servis, lampiran per servis, master bertingkat + ubah nama, responsif layar kecil.

---

# Update 15: Fase 2D perjanjian pinjam + kontrak servis - 2026-12-19 (selesai kode)
Pertanyaan pengguna: "perjanjian pinjam itu untuk apa". Jawab: template teks syarat peminjaman (maks 4096 karakter), dipilih per aset, teksnya dicetak di atas tanda tangan struk check-out (PRD 4.4). Struk = 2H, jadi di 2D teks baru tampil di detail aset.

## Dibuat
- `supabase/migrations/0004_agreements.sql` (JALANKAN setelah 0003; tabel sudah ada dari 0001): nama perjanjian unik per org (tak peka huruf besar, 1-120 karakter); nomor kontrak unik per org bila diisi (banyak kontrak tanpa nomor boleh); batas panjang kontrak (nomor 60, deskripsi 500, catatan 2000); indeks.
- `src/lib/agreements.ts` (murni): `cleanLoan`, `cleanService` (validasi, CRLF->LF, tanggal sah, vendor uuid; wajib nomor ATAU deskripsi), `expiryState` (none/ok/soon<=30 hari/expired; berakhir hari ini masih berlaku), `serviceLabel`, `inUseMessage`.
- `/master/agreements` (admin/manager tulis; lain baca): tambah, ubah (`<details>` per baris), hapus; tampil jumlah aset pemakai + lencana kedaluwarsa kontrak. Link "Perjanjian dan kontrak" di `/master`.
- Form aset: dropdown "Perjanjian pinjam" dan "Kontrak servis" (`AssetForm`, `opts.ts`, `actions.ts`). Detail aset: nama perjanjian + "Lihat teks", kontrak + vendor + lencana tanggal.
- Tes: `tests/agreements.test.ts` (masuk `npm test`, total 11 file); smoke SQL 9g (unik nama/nomor, panjang, peran, lintas-org lewat FK komposit, vendor lintas-org). Total error DB diharapkan = 39. `docs/DEPLOY.md` bagian 9.

## Perilaku penting
- Hapus perjanjian/kontrak yang dipakai aset DITOLAK di app (hitung aset). DB sendiri hanya mengosongkan kolom aset (FK set null); sengaja tanpa trigger karena menghapus organisasi (cascade) akan terblokir.
- Hitung pemakai di halaman = aset tidak dihapus; cek hapus = semua aset (termasuk soft delete), jadi lebih ketat.

## Bug ditemukan saat uji
- Hanya kesalahan di tes saya (UPDATE di subquery, bukan CTE). Kode tidak ada bug baru.

## Status uji (sandbox)
- `npm test` lulus (11 file), `tsc` bersih, `next build` sukses (+ /master/agreements), DB Postgres 16: 39=39 OK.
- BELUM: halaman belum dicoba ke Supabase sungguhan; tampilan layar kecil.

## Belum / ide
- Teks perjanjian belum tampil di check-out (`/circulation`) dan belum dicetak: menunggu struk 2H.
- Kontrak servis berakhir BELUM masuk email pengingat 2C dan belum ada laporan "kontrak servis" (mudah ditambah: `planStaff` + satu laporan).
- Impor/ekspor CSV aset belum punya kolom perjanjian/kontrak.
- Aset baru belum otomatis memakai perjanjian bawaan.

## Berikutnya
1. UJI E2E Supabase sungguhan (DEPLOY 5-9): gerbang sebelum fitur baru.
2. 2H struk check-out (teks perjanjian + tanda tangan), lalu 2E field kustom, 2F kolom kustom, 2G scan kamera.
3. Kontrak servis berakhir -> email pengingat + laporan.

---

# Update 16: Fase 2H struk check-out/in - 2026-12-19 (selesai kode)
Cek awal sesi: `point.md` upload = `point.md` di zip (identik). PRD di zip lebih baru dari upload (sudah ada tanda SELESAI 2B/2C/2D); yang dipakai = PRD di zip.

## Keputusan desain
- Struk tanpa tabel baru. Struk = tampilan baris `asset_history` (jenis check_out/check_in) yang punya `created_at` SAMA (semua baris satu RPC berbagi waktu transaksi). Alamat struk: `/receipt?k=out|in&at=<created_at>`. Cetak ulang dari riwayat aset memakai alamat yang sama (satu struk = satu batch).
- Satu struk per personel (check-in massal bisa banyak orang), tiap struk satu halaman A4 potret. PDF lewat dialog cetak browser, sama seperti laporan.
- Teks perjanjian pinjam dibaca dari perjanjian aset SAAT CETAK (bukan snapshot): kalau teks perjanjian diubah sesudahnya, cetak ulang memakai teks baru. Teks sama untuk beberapa aset = tampil sekali, perjanjian beda = tampil semua bernama. Hanya struk check-out; check-in tidak memuat perjanjian.
- Jatuh tempo disimpan di riwayat (`asset_history.due_on`), karena `assets.due_date` dikosongkan saat check-in. Riwayat check-out lama (sebelum 0005): jatuh tempo tampil "-".

## Dibuat
- `supabase/migrations/0005_receipts.sql` (JALANKAN setelah 0004): kolom `asset_history.due_on date`, indeks `asset_history_receipt_idx (org_id, entry_type, created_at)`, `create or replace` `checkout_assets` (isi `due_on`; tanda tangan fungsi sama, grant tetap).
- `src/lib/receipt.ts` (murni): `parseAt` (validasi ketat timestamptz, pulihkan "+" jadi spasi), `receiptHref`, `buildReceipts` (kelompok per personel, urut nomor natural, dedupe perjanjian, perjanjian teks kosong dilewati, personel dihapus = "(personel dihapus)").
- `src/app/receipt/page.tsx`: struk A4 (header/footer org dari `org_settings`, tabel aset, perjanjian, pernyataan, dua kolom tanda tangan Peminjam/Petugas, kolom tanggal). Query `.in(...)` dipecah per 100 id. 404 bila `k`/`at` tak sah atau tak ada baris.
- `circulation/actions.ts`: setelah RPC sukses, redirect membawa `rc` + `at` (ambil `created_at` riwayat terbaru aset pertama). `circulation/page.tsx`: tombol "Cetak struk" (tab baru). Detail aset > Riwayat: tautan "Struk" di entri Check-out/Check-in.
- Tes: `tests/receipt.test.ts` (masuk `npm test`, total 12 file); smoke SQL 9h (due_on tersimpan, satu RPC satu `created_at`, cari lewat `created_at`, operator baca, org lain 0, update riwayat langsung ditolak). DB diharapkan = 40 error. `docs/DEPLOY.md` bagian 10. PRD 2H ditandai.

## Status uji (sandbox)
- `npm test` lulus (12 file), `tsc --noEmit` bersih, `next build` sukses (+ /receipt), DB Postgres 16: 40=40 OK.
- BELUM: halaman struk belum dilihat di browser/dicetak (page-break, tampilan A4); belum dicoba ke Supabase sungguhan (filter `.eq("created_at", at)` dengan teks mikrodetik dari PostgREST: kalau tidak cocok, struk 404; cek di uji manual). Semua "BELUM" update 10-15 masih berlaku.

## Batasan
- Struk tidak punya nomor sendiri. Cetak ulang = seluruh batch transaksi yang sama, bukan pilih sebagian aset.
- Struk check-out dari alur satuan di detail aset: lewat `/circulation` (tombol Check-out aset membawa nomor), bukan halaman terpisah.
- Tanda tangan = kolom kosong untuk tanda tangan basah (belum tanda tangan digital di layar).
- Perjanjian pinjam belum otomatis tampil di formulir check-out sebelum submit (hanya di struk).

## Berikutnya (urut PRD 3.2 + 9)
Fase 2A-2D, 2H selesai kode. Sisa Fase 2: 2E field kustom per tipe aset, 2F kolom kustom per user, 2G scan kamera. Lalu Fase 3 (disposal, template impor tersimpan, API/webhook). Gerbang yang menumpuk: UJI E2E Supabase sungguhan (DEPLOY 5-10). Opsi kecil: kontrak servis berakhir -> email + laporan, kolom perjanjian/kontrak di CSV aset.

---

# Update 17: Fase 2E field kustom per tipe aset - 2026-12-19 (selesai kode)
Pengguna ketik "lanjut fase 23" lalu klarifikasi "2e maksudku" -> yang dikerjakan = 2E.

## Keputusan desain
- Pengganti Fields/FieldTemplates/UDF asli, disederhanakan: field MENEMPEL pada satu tipe aset dan berlaku juga untuk semua tipe turunan (tanpa tabel template). Nilai di `assets.custom` (jsonb), kunci = uuid field.
- 5 jenis: Teks (maks 500), Angka, Tanggal, Ya/Tidak, Daftar pilihan (1-50 nilai, tiap maks 60). Maks 30 field per tipe. Opsi "wajib diisi". Urutan tampil: leluhur dulu (akar -> daun), lalu urutan, lalu nama.
- Jenis field TIDAK bisa diubah setelah dibuat (nilai lama jadi tak cocok). Pilihan daftar boleh diubah; nilai lama yang sudah tak ada di daftar tetap tampil.
- Ganti tipe aset: nilai milik field tipe lama TIDAK dihapus (tetap di jsonb, balik ke tipe lama = muncul lagi). Hanya field yang berlaku untuk tipe terpilih yang dibaca dari form; input field tak berlaku diabaikan server (aman walau klien diakali).
- Hapus field: baris definisi hilang; nilainya yatim di jsonb (tidak tampil, tidak dibersihkan).

## Dibuat
- `supabase/migrations/0006_custom_fields.sql` (JALANKAN setelah 0005): tabel `custom_fields` (RLS: anggota baca, admin/manager tulis; FK komposit ke `asset_types` on delete cascade; unik nama per tipe tak peka huruf besar; CHECK jenis vs pilihan; trigger batas 30 field + panjang pilihan), kolom `assets.custom jsonb default '{}'` + CHECK objek dan maks 16000 byte.
- `src/lib/customFields.ts` (murni): `chain` (tahan siklus), `applicable`, `appliesTo`, `parseValue`, `readValues`, `mergeCustom`, `display`, `formValue`, `cleanField`. `src/lib/customLoad.ts` (muat tipe + field).
- `src/components/CustomInputs.tsx` (klien): mengikuti dropdown tipe di form; field tak berlaku disembunyikan + `disabled` (tidak terkirim).
- `/master/fields` (+ tombol "Field kustom" di `/master`): pilih tipe, daftar field diwarisi (baca saja), tambah/ubah/hapus.
- Form aset (baru + ubah) memuat "Data kustom"; `createAsset`/`updateAsset` memvalidasi + menggabung; detail aset punya kartu "Data kustom".
- Tes: `tests/customFields.test.ts` (masuk `npm test`, total 13 file); smoke SQL 9i (unik, CHECK, batas 30, jsonb tak sah/terlalu besar, operator ditolak lewat RLS, org lain 0, FK lintas org, cascade hapus tipe). DB diharapkan = 51 error. `docs/DEPLOY.md` bagian 11.

## Status uji (sandbox)
- `npm test` lulus (13 file), `tsc --noEmit` bersih, `next build` sukses (+ /master/fields), DB Postgres 16: 51=51 OK.
- Bug tes ditemukan: tes operator awalnya kena trigger batas 30, bukan RLS (tes hampa). Diperbaiki pakai tipe kosong; sekarang error = "violates row-level security policy".
- BELUM: UI belum dicoba di browser (tampil/sembunyi saat ganti tipe, hydration) dan belum ke Supabase sungguhan.

## Batasan / belum
- Field kustom BELUM ada di impor/ekspor CSV, daftar aset (kolom), pencarian, laporan, dan riwayat perubahan (ubah nilai kustom tidak dicatat di `asset_history`).
- Tidak ada template field yang dipakai ulang antar tipe (salin manual).
- Nilai yatim setelah hapus field tidak dibersihkan.

## Berikutnya
Sisa Fase 2: 2F kolom kustom per user (tampilan kolom daftar aset; bisa sekalian menampilkan field kustom sebagai kolom), 2G scan kamera. Lalu Fase 3. Gerbang yang menumpuk: UJI E2E Supabase sungguhan (DEPLOY 5-11). Opsi kecil: field kustom di CSV/laporan, kontrak servis berakhir -> email + laporan.

---

# Update 18: Fase 2F kolom daftar aset per user - 2026-12-19 (selesai kode)
Pengguna: "lanjut 2f".

## Keputusan desain
- Cakupan: daftar aset saja (personel/vendor belum). Per user per organisasi. Yang disimpan = urutan kunci kolom saja (bukan urutan sort). Sort lewat URL `?sort=&dir=`.
- Katalog 20 kolom (Nomor, Nama, Tipe, Lokasi, Status, Kondisi, Pabrikan, Merek, Model, No. seri, Dipegang, Jatuh tempo, Audit terakhir, Vendor, Tgl beli, Harga beli, Garansi s.d., Servis berikutnya, Kode akun, No. PO) + SEMUA field kustom 2E (`cf:<uuid>`). Standar = Nomor, Nama, Tipe, Lokasi, Status, Dipegang.
- Kolom Nama wajib (tautan ke detail); dipaksa ada walau tak dicentang. Kunci tak dikenal / field kustom yang sudah dihapus dibuang diam-diam saat baca. Maks 40 kolom.
- Atur urutan tanpa JS klien/drag: centang + angka urutan (kosong = urutan katalog, setelah yang berangka).
- Sort hanya untuk kolom nyata di tabel `assets` yang sedang tampil (nomor, nama, merek, model, seri, pabrikan, jatuh tempo, audit, tgl beli, harga, garansi, servis berikutnya, kode akun, PO). Tipe/lokasi/status/vendor/dipegang/kustom tidak bisa diurut (butuh join). Nilai kosong selalu di akhir. Urutan kedua = nomor aset (stabil untuk paging). Nama kolom sort tidak pernah dari input mentah (whitelist).
- Query hanya select kolom yang perlu dan lookup hanya untuk kolom yang tampil.
- Ekspor CSV tidak ikut pilihan kolom (tetap kolom lengkap).

## Dibuat
- `supabase/migrations/0007_grid_views.sql` (JALANKAN setelah 0006): `grid_views` (org, user, grid='assets', `columns text[]` 1-40, unik per org+user+grid, trigger panjang kunci 1-80), RLS: hanya pemilik DAN masih anggota org. Grant eksplisit.
- `src/lib/gridColumns.ts` (murni): `CATALOG`, `cleanColumns`, `parseColumnsForm`, `selectList`, `sortFor`, `cellText`, `idsNeeded`.
- `src/app/(app)/assets/columns.ts`: `saveColumns` (upsert), `resetColumns` (hapus baris); `back` hanya path `/assets...` (whitelist regex).
- `src/components/ColumnsPanel.tsx` (panel "Kolom tabel" di `/assets`); `assets/page.tsx` ditulis ulang: kolom dinamis, judul bisa diklik (panah), pager membawa sort.
- Tes: `tests/gridColumns.test.ts` (masuk `npm test`, total 14 file); smoke SQL 9j (unik, CHECK, 41 kolom, kunci 81 karakter, tampilan atas nama user lain ditolak RLS, non-anggota ditolak, user lain tak bisa lihat/ubah/hapus). DB diharapkan = 58 error. `docs/DEPLOY.md` bagian 12.

## Status uji (sandbox)
- `npm test` lulus (14 file), `tsc --noEmit` bersih, `next build` sukses, DB Postgres 16: 58=58 OK (semua error berasal dari alasan benar: unik/CHECK/trigger/RLS).
- BELUM: tampilan di browser (panel, tabel lebar, panah sort), query PostgREST dinamis (select kolom campur + `order` dengan `nullsFirst`), `upsert onConflict` ke Supabase sungguhan.

## Batasan / belum
- Hanya daftar aset. Personel/vendor tetap kolom tetap. Tanpa drag-and-drop dan tanpa lebar kolom tersimpan.
- Sort tidak ikut disimpan (hilang saat buka ulang tanpa `?sort`).
- Tidak ada tampilan "bersama" per organisasi (PRD asli punya SystemGrids bawaan sistem; di sini default tetap di kode).
- Pencarian dan filter tidak berubah (tetap nama/nomor/seri/merek/model).

## Berikutnya
Sisa Fase 2: 2G scan barcode lewat kamera browser (`@zxing/browser`). Lalu Fase 3 (disposal, template impor tersimpan, API/webhook). Gerbang yang menumpuk: UJI E2E Supabase sungguhan (DEPLOY 5-12). Opsi kecil: kolom/field kustom di CSV dan laporan, kolom per user untuk personel/vendor, kontrak servis berakhir -> email + laporan.

---

# Update 19: Fase 2G scan barcode kamera - 2026-12-19 (selesai kode)
Cek awal sesi: `point.md` upload = `point.md` di zip (identik). Pengguna: "lanjutkan fase 2G".

## Keputusan desain
- Library `@zxing/browser` + `@zxing/library` (dimuat dinamis hanya saat tombol ditekan, tidak membebani halaman lain). Format dibaca: Code 128 (label 1B), Code 39, EAN-13/8, UPC-A, QR. `TRY_HARDER` aktif.
- Satu komponen klien `ScanButton` dengan 3 mode: `append` (tambah ke textarea, kamera terus menyala, satu nomor per baris), `fill` (isi satu kolom lalu tutup), `search` (buka `/search?q=...`, pencarian lama sudah langsung membuka detail bila nomor cocok persis).
- Tanpa migrasi DB, tanpa server action baru: hasil scan hanya mengisi kolom yang sudah ada, jadi semua cek peran/RLS lama tetap berlaku.
- Anti-ganda: kode sama (tak peka huruf besar) diterima lagi hanya setelah jeda 1,5 dtk; nomor yang sudah ada di textarea tidak ditambah (pesan "sudah ada di daftar"). Bip WebAudio + getar (opsional, gagal diam-diam).
- Kamera dimatikan (track dihentikan) saat Selesai, Esc, tombol X, dan unmount. Pesan Indonesia untuk: bukan HTTPS, tak ada API kamera, izin ditolak, kamera tak ada, kamera dipakai aplikasi lain.

## Dibuat / diubah
- `src/lib/scan.ts` (murni): `cleanCode`, `acceptScan`, `appendCode`, `searchHref`, `cameraSupport`, `cameraError`. `tests/scan.test.ts` (masuk `npm test`, total 15 file).
- `src/components/ScanButton.tsx` (klien, modal video + daftar hasil).
- Dipasang: `/circulation` (append ke `#nomor`), `/audit` (append, hanya bila boleh audit), `Shell` header (ikon scan -> pencarian), `AssetForm` (fill `#asset_number`, "Scan nomor dari stiker"). `id` ditambah pada textarea/input terkait.
- Dependensi baru: `@zxing/browser@^0.1.5`, `@zxing/library@^0.21.3`. `docs/DEPLOY.md` bagian 13. PRD 2G ditandai.

## Status uji (sandbox)
- `npm test` lulus (15 file), `tsc --noEmit` bersih, `next build` sukses.
- Verifikasi dekoder nyata: zxing (hints sama dengan UI) membaca Code 128 / QR / Code 39 buatan bwip-js, dan label PDF buatan `renderLabels` yang dirender ke PNG (preset a4-24 @110dpi, a4-65 @300dpi, a4-14 @150dpi): semua nomor terbaca. Preset 65/lembar @110dpi TIDAK terbaca (modul < 1 px): batas fisik, kamera HP perlu jarak dekat.
- BELUM: tidak ada browser/kamera di sandbox, jadi UI modal, izin kamera, `getUserMedia`, iOS Safari, cleanup stream belum dicoba nyata. Perlu uji di HP (DEPLOY bagian 13). Semua "BELUM" update 10-18 masih berlaku (Supabase sungguhan).

## Batasan / belum
- Tanpa pilih kamera depan/belakang manual, tanpa senter (torch), tanpa zoom. Memakai `facingMode: environment` (ideal).
- Scan hanya untuk nomor aset di check-out/in, audit, form aset, pencarian. Belum untuk nomor personel/vendor di form check-out (personel dipilih lewat dropdown).
- Tidak ada fallback `BarcodeDetector` bawaan browser (zxing cukup, sedikit lebih berat di HP lama).

## Berikutnya
FASE 2 SELESAI KODE (2A-2H). Lanjut Fase 3: disposal aset (alasan, metode, harga jual, biaya), template impor tersimpan, API publik + webhook. Gerbang yang terus menumpuk: UJI E2E Supabase sungguhan (DEPLOY 5-13) + uji HP untuk scan. Opsi kecil: field kustom di CSV/laporan, kolom per user untuk personel/vendor, kontrak servis berakhir -> email + laporan, edit entri servis, master bertingkat + ubah nama, responsif layar kecil.

---

# Update 20: Fase 3A pelepasan aset (disposal) - 2026-12-19 (selesai kode)
Pengguna minta Fase 3 dikerjakan per step seperti Fase 2. Isi Fase 3 di PRD 3.3: (3A) disposal, (3B) template impor tersimpan, (3C) API publik + webhook; migrasi Firebird DIBATALKAN; super admin platform = opsional. Urutan: 3A, 3B, 3C.

## Keputusan desain
- Aset dilepas TIDAK di-soft-delete: tetap ada (riwayat + laporan) dengan `assets.disposed_on`. Keluar dari: check-out, audit, penyusutan, servis (jatuh tempo dikosongkan), pengingat garansi, dashboard, daftar aset default, laporan aset/garansi/keuangan/servis.
- Satu aset = satu catatan pelepasan aktif (`unique (org_id, asset_id)`). Batalkan pelepasan = hapus catatan + `disposed_on` null; jejak tetap di `asset_history` (`disposal`, `reinstated`).
- Metode: Dijual, Tukar tambah, Dihibahkan, Dibuang/dihancurkan, Hilang, Dicuri, Lainnya. Harga jual hanya untuk Dijual/Tukar tambah (CHECK DB + app).
- Nilai buku saat lepas = snapshot (harga beli - akumulasi susut pada tanggal lepas, mesin 2A). Tanpa harga beli = null. Untung/rugi = harga jual - biaya - nilai buku (null bila nilai buku null, bukan 0).
- Hanya admin/manager (RPC `security definer`, tabel hanya SELECT untuk authenticated). Operator/viewer tidak bisa.
- Tidak boleh melepas aset yang sedang dipinjam; tanggal lepas tidak boleh di masa depan.

## Dibuat
- `supabase/migrations/0008_disposal.sql`: kolom `disposed_on`, tabel `asset_disposals` (RLS select anggota), constraint riwayat + 2 jenis baru, RPC `dispose_asset`, `reinstate_asset`, `create or replace` `checkout_assets` (tolak dilepas) dan `add_audit` (lewati dilepas).
- `src/lib/disposal.ts` (murni): `METHODS`, `cleanDisposal`, `parseMoney`, `bookValueOn`, `gainLoss`. `tests/disposal.test.ts`.
- `src/app/(app)/assets/disposal.ts` (aksi `disposeAsset`, `reinstateAsset`), `assets/[id]/dispose/page.tsx` (form + nilai buku hari ini), banner + tombol di detail aset, pengaman: edit aset dan tambah servis ditolak untuk aset dilepas.
- Laporan baru `disposals` "Aset dilepas" (rentang tanggal, filter tipe/lokasi, total + untung/rugi); `buildDisposals` di `reports.ts`, test di `tests/reports.test.ts` (jumlah jenis laporan jadi 11).
- Daftar aset: filter "Aktif" (default) / Dipinjam / Terlambat / Dilepas; ekspor CSV mengikuti. `ENTRY_LABEL` tambah 2 jenis (laporan riwayat bisa disaring).
- Smoke SQL 9k (15 error baru): total DB diharapkan = 73. `docs/DEPLOY.md` bagian 14. PRD 3.3 + tabel fase ditandai.

## Bug ditemukan + diperbaiki
- Uang rupiah: parser CSV umum membaca `100.000` sebagai 100 (titik tunggal = desimal), salah 1000x. Dibuat `parseMoney` khusus: pola `1.500.000` / `100.000` = ribuan; `1500.5` dan `12,5` tetap desimal. Form diberi petunjuk "titik = ribuan". CATATAN: form aset (harga beli) pakai `num` lama dan MASIH punya perilaku itu (`100.000` -> 100). Perlu diperbaiki di langkah kecil berikutnya.

## Status uji (sandbox)
- `npm test` lulus (16 file), `tsc --noEmit` bersih, `next build` sukses (+ /assets/[id]/dispose), DB Postgres 16: 73=73 OK (Postgres dipasang ulang lewat apt di sesi ini).
- BELUM: halaman belum dicoba di browser dan ke Supabase sungguhan (RPC lewat PostgREST, pesan error). Semua "BELUM" update 10-19 masih berlaku.

## Batasan / belum
- Impor CSV tidak menyentuh pelepasan; belum ada pelepasan massal (satu aset per kali).
- Aset dilepas masih muncul di pencarian global dan bisa dicetak labelnya (sengaja, untuk menemukan riwayat).
- Dashboard belum menampilkan jumlah aset dilepas.
- Lampiran aset dilepas masih bisa ditambah/dihapus (sengaja).

## Berikutnya
3B template impor tersimpan, lalu 3C API publik + webhook. Kecil: perbaiki parser uang di form aset (`100.000`), pelepasan massal, hitungan dilepas di dashboard. Gerbang yang menumpuk: UJI E2E Supabase sungguhan (DEPLOY 5-14) + uji HP scan.



---

# Update 21: perbaiki parser uang (form aset, servis, impor CSV) - 2026-12-19 (selesai kode)
Pengguna usul: perbaiki parser uang di form aset dulu (kecil, bahaya data), baru lanjut 3B. Cek awal sesi: `point.md` upload = `point.md` di zip (identik).

## Masalah (3 tempat, semua sama akar)
- Form aset (harga beli, nilai pasar, nilai sisa): `num()` lama = `Number(v.replace(",", "."))`. `100.000` -> 100 (salah 1000x, tanpa error). `1.500.000` -> NaN -> disimpan KOSONG diam-diam. Input rusak ("abc") juga jadi kosong diam-diam.
- Form servis (biaya tenaga, suku cadang, pajak): `num()` yang sama.
- Impor CSV aset: `parseNumber` umum baca titik tunggal sebagai desimal -> `100.000` = 100 (sama salah).
- Tidak ada cek negatif / batas `numeric(15,2)` di form (error mentah DB "numeric field overflow").

## Perbaikan
- `src/lib/money.ts` (baru, murni): `parseMoney` (pindah dari disposal.ts, diperketat), `cleanMoney`, `cleanYears`, `MAX_MONEY`.
  - `100.000` / `1.500.000` = ribuan; `1.500.000,50`, `1,500,000.50`, `Rp1.500.000,-`, `1500.5`, `12,5` benar.
  - TOLAK (bukan tebak): titik banyak tak beraturan (`1.000.00`), koma tunggal + 3 digit atau lebih (`1,500`), huruf, `1e6`.
  - `cleanMoney`: kosong = null, wajib 0..9.999.999.999.999, bulatkan 2 desimal, salah = pesan error berlabel.
  - `cleanYears` (masa manfaat): koma/titik = desimal, > 0, maks 9999,99.
- Form aset (`assets/actions.ts`) dan servis (`service/actions.ts`): salah input = `fail(back, pesan)`, TIDAK lagi jadi kosong diam-diam. `num` dihapus dari `format.ts` (diganti `raw`).
- Impor CSV (`import.ts`): kolom uang (Harga Beli, Nilai Pasar, Nilai Sisa) pakai jenis baru `money`; Masa Manfaat tetap `num` biasa.
- `disposal.ts` re-export `parseMoney` (tes lama tetap jalan).
- Tes: `tests/money.test.ts` (masuk `npm test`, total 17 file): ribuan, desimal, tolak ambigu, roundtrip nilai DB -> form, batas, tahun, impor CSV 3 baris. Uji mutasi: matikan pola ribuan -> tes gagal (tidak hampa).

## Status uji (sandbox)
- `npm test` lulus (17 file), `tsc --noEmit` bersih, `next build` sukses.
- DB tidak disentuh (tanpa migrasi), jadi uji DB tidak perlu diulang.
- BELUM: form belum dicoba di browser / Supabase sungguhan (pesan error via `?err=`).

## Batasan / belum
- Field kustom jenis Angka (`customFields.ts parseNum`) punya parser sendiri: koma -> desimal, titik ribuan hanya bila pola `1.234`; BUKAN uang, tidak diubah.
- Ekspor CSV menulis angka polos (`1500000.5`), aman dibaca ulang oleh parser baru (diuji).
- Data lama yang sudah salah tersimpan (mis. 100 padahal 100.000) TIDAK diperbaiki otomatis; cek manual harga beli aset yang diinput lewat form sebelum update ini.

## Berikutnya
3B template impor tersimpan, lalu 3C API publik + webhook. Kecil: pelepasan massal, hitungan dilepas di dashboard. Gerbang yang menumpuk: UJI E2E Supabase sungguhan (DEPLOY 5-14) + uji HP scan.


---

# Update 22: Fase 3B template impor tersimpan - 2026-12-19 (selesai kode)
Pengguna: "lanjut 3b". Cek awal sesi: point.md upload = point.md zip. Cakupan 3B = PEMETAAN KOLOM yang bisa disimpan (PRD 4.10). Mode "Update" (timpa data ada) TIDAK termasuk (fitur besar sendiri).

## Keputusan desain
- Template = pemetaan `{kunci field: judul kolom di file}`, per organisasi, per jenis data (aset/personel/vendor). Disimpan jsonb (bukan tabel item terpisah). Nama unik per (org, jenis) tak peka huruf besar (`name_key` generated). Maks 20 per jenis, maks 40 kolom, judul 1-200 karakter.
- Tanpa pemetaan dari klien = perilaku lama (cocok judul dengan label field). Klien selalu kirim pemetaan hasil tebakan (`autoMap`) setelah file dipilih, jadi file dari template unduhan/ekspor tetap jalan tanpa disentuh.
- Judul di pemetaan yang tidak ada di file = FATAL (bukan diam-diam kosong); field wajib belum dipetakan = fatal; satu judul dipakai dua field = ditolak; field tak dipetakan = tidak diimpor (kolomnya masuk "Kolom diabaikan").
- Banding judul: `norm` (huruf kecil, buang non-alfanumerik); judul non-Latin yang norm-nya kosong dibanding lewat `hkey` (supaya `名前` dan `価格` tidak dianggap sama).
- Hanya admin/manager simpan/hapus (RLS + app); semua anggota org bisa baca. Simpan nama sama = ganti isi (upsert `org_id,kind,name_key`).

## Dibuat / diubah
- `supabase/migrations/0009_import_templates.sql` (JALANKAN setelah 0008): tabel, trigger cek isi pemetaan + batas 20, RLS (select anggota, tulis admin/manager), grant eksplisit, `created_by default auth.uid()`.
- `src/lib/import.ts`: `buildRows(kind, parsed, refs, mapping?)`, `autoMap`, `cleanMapping`, `cleanTemplateName`, `hkey`, `MAX_TEMPLATES`; `isKind` pakai `Object.hasOwn` (dulu `"toString" in SPECS` = true).
- `import/actions.ts`: `runImport` baca `mapping` (JSON, divalidasi ulang di server), `saveImportTemplate`, `deleteImportTemplate`.
- `import/ImportForm.tsx` ditulis ulang: baca judul + 1 baris contoh dari 64 KB awal file di browser (dekode sama dengan server: UTF-8 ketat, fallback Windows-1252), dropdown pemetaan per field, pilih template, peringatan judul hilang, simpan template. `import/page.tsx`: muat template, kartu "Template pemetaan" + Hapus, Flash.
- Tes: `tests/importTemplates.test.ts` (masuk `npm test`, total 18 file). Smoke SQL 9l; total error DB diharapkan = 85. `docs/DEPLOY.md` bagian 15. PRD 3.3 ditandai.

## Bug ditemukan saat uji
- Trigger DB: pemetaan bukan objek (mis. array) memberi error mentah "cannot call jsonb_each on a non-object" karena trigger jalan sebelum CHECK. Ditambah cek eksplisit dengan pesan jelas.
- Dua kesalahan di tes SQL saya (CTE ubah-data di dalam subquery; hitungan 22 bukan 23). Bukan bug kode.
- Uji mutasi: matikan fatal "judul tak ada di file" -> tes gagal (tidak hampa).

## Status uji (sandbox)
- `npm test` lulus (18 file), `tsc --noEmit` bersih, `next build` sukses, DB Postgres 16: 85=85 OK (Postgres dipasang ulang lewat apt; `node_modules` dipasang ulang `npm ci`).
- BELUM: UI pemetaan belum dicoba di browser (dropdown, hydration, `router.refresh` setelah simpan, `slice().arrayBuffer()` file besar); upsert `onConflict: "org_id,kind,name_key"` ke PostgREST sungguhan (kolom generated); semua "BELUM" update 10-21 masih berlaku.

## Batasan / belum
- Tanpa mode Update (timpa), tanpa pemisah/qualifier bebas (parser sudah auto `, ; tab`), tanpa pratinjau beberapa baris (hanya 1 baris contoh per kolom), nilai picklist baru TIDAK dibuat otomatis (tetap error "tidak ditemukan").
- Mengganti nama template = simpan nama baru + hapus lama (belum ada tombol ubah nama).
- Template lama dengan field yang sudah tidak ada di kode: field usang dibuang saat template dipakai di form (tidak dikirim ke server), dan hilang dari template saat disimpan ulang.

## Berikutnya
3C API publik + webhook (terakhir di Fase 3). Kecil: pelepasan massal, hitungan dilepas di dashboard, mode Update impor. Gerbang yang menumpuk: UJI E2E Supabase sungguhan (DEPLOY 5-15) + uji HP scan.


---

# Update 23: Fase 3C API publik + webhook - 2026-12-19 (selesai kode) -> FASE 3 SELESAI KODE
Pengguna: "cek point.md kerjakan step 3c". Cek awal sesi: point.md upload = point.md zip (identik).

## Keputusan desain
- API v1 BACA SAJA (GET/HEAD). Alasan: RPC tulis (checkout dll) memakai `auth.uid()` + cek peran; dari service_role tidak bisa. Tulis lewat API = pekerjaan terpisah.
- Kunci API per org, hanya admin: `amk_` + 43 char base64url; simpan SHA-256 saja; tampil sekali (state form `useActionState`, bukan URL). Maks 20 aktif, kedaluwarsa opsional (30/90/365 hari), cabut = `revoked_at`. API memakai klien service_role: SETIAP query wajib `.eq("org_id")` (diuji: tiap query ke tabel data dicek ada filter org, tak ada `select *`).
- Webhook: trigger DB mengisi antrean `webhook_deliveries` (satu baris per endpoint berlangganan, payload snapshot saat kejadian). Pengirim = worker server. Minimal-sekali (bisa ganda; dedup lewat `id`). Tanda tangan `X-AssetManager-Signature: t=..,v1=HMAC_SHA256(secret,"t.body")`. Retry +1/5/30 mnt, +2/12 jam, lalu dead (6 percobaan). 10 dead berturut-turut = endpoint dimatikan otomatis. Simpan terkirim 14 hari, dead 30 hari.
- Anti-SSRF: URL wajib https, tanpa user:pass, bukan IP/host internal; DAN saat konek `lookup` node:https menolak alamat non-publik (tak ada celah DNS-rebinding); redirect tidak diikuti; IPv6 default-tolak (hanya 2000::/3 bukan dokumentasi/Teredo; 6to4 dan ::ffff: dicek IPv4-nya). URL dicek ulang saat kirim.
- Secret webhook tidak bisa dibaca role authenticated (hak kolom); hanya service_role. Hash kunci API juga tak bisa dibaca dari browser. Akibat: query ke dua tabel itu WAJIB sebut kolom (bukan `select *`).
- Cron: `vercel.json` tambah `/api/cron/webhooks` 01:30 UTC (Hobby: 1x/hari). Untuk cepat: Pro tiap menit, atau pemanggil luar + `CRON_SECRET`, atau tombol "Jalankan antrean sekarang" di UI.

## Dibuat
- `supabase/migrations/0010_api_webhooks.sql` (JALANKAN setelah 0009): `api_keys`, `webhook_endpoints` (maks 10/org, CHECK events <@ daftar 11 peristiwa), `webhook_deliveries`; trigger pada `asset_history` (checked_out/in, audited, location_changed, status_changed, disposed, reinstated), `assets` (created, deleted=soft delete), `service_entries` (created; completed saat `completed_on` terisi, termasuk entri langsung selesai = created+completed); RPC `enqueue_webhook_test`, `retry_webhook_delivery` (admin); service_role: `claim_webhook_deliveries(limit, org)` (`for update skip locked`, ambil ulang yang macet >5 mnt), `purge_webhook_deliveries`.
- `src/lib/`: `webhookEvents.ts` (daftar peristiwa, aman di klien), `webhook.ts` (isPublicIp, validateWebhookUrl, guardedLookup, sign/verifySignature, httpsPost, deliverOne, nextState), `webhookRun.ts` (worker), `apiKeys.ts`, `apiRoutes.ts` (router + serializer), `cronAuth.ts` (dipakai juga oleh cron reminders).
- Rute: `/api/v1/[[...path]]` (me, assets, assets/{id|nomor}, .../history, personnel, vendors, asset_types, locations, custom_fields), `/api/cron/webhooks`. Middleware: `/api/v1/*` dan cron langsung lewat tanpa panggilan Supabase Auth.
- UI `/settings/api` (admin saja; tombol di `/settings`): kunci, endpoint (uji, aktif/mati, hapus), antrean 20 terakhir + hitungan + kirim ulang + jalankan sekarang. `src/components/ApiForms.tsx`.
- Dokumen: `docs/API.md` (referensi + contoh verifikasi HMAC), `docs/DEPLOY.md` bagian 16, PRD 3C ditandai.
- Tes baru (masuk `npm test`, total 21 file): `webhook.test.ts` (IP publik/privat v4+v6, validasi URL termasuk trik desimal/hex/oktal, guardedLookup, HMAC, deliverOne, jadwal ulang, daftar peristiwa app = CHECK migrasi), `api.test.ts` (kunci cabut/kedaluwarsa/throttle, filter, kursor, 400/404/405, isolasi org, invarian org_id), `webhookRun.test.ts` (retry, dead, auto-disable, org, batch, macet, balapan kirim-ulang), `tests/fakeDb.ts`. Smoke SQL 9m; total error DB diharapkan = 113.

## Status uji (sandbox)
- `npm test` lulus (21 file), `tsc --noEmit` bersih, `next build` sukses (+ /api/v1, /api/cron/webhooks, /settings/api), DB Postgres 16: 113=113 OK.
- Uji mutasi: 13 mutan (aturan IP, user:pass, cek tanda tangan, batas percobaan, filter org, soft delete, disposed, cabut, kedaluwarsa, guard status sending, auto-disable, p_org) semua gagal-terdeteksi.
- Uji soket nyata (adhoc, bukan di suite): server HTTPS self-signed lokal: POST + header + badan benar, redirect 302 tak diikuti, respons besar dipotong, timeout 10 dtk jalan, `localhost` ditolak guardedLookup.
- BELUM: Supabase/Vercel sungguhan (PostgREST `.or`, `.gte`, `.not`, `rpc` claim; cron Vercel; trigger di basis data nyata dengan RLS); penerima webhook nyata (webhook.site); tampilan UI di browser (useActionState, tombol Salin); kolom grant `api_keys`/`webhook_endpoints` lewat PostgREST (select kolom eksplisit sudah dipakai di UI).

## Bug ditemukan + diperbaiki
- Worker: endpoint milik org lain (id cocok, org beda) dianggap pending/retry, bukan dead. Diperbaiki (tes menangkap).
- Impor client component dari `webhook.ts` menarik `node:crypto` ke bundel klien (build gagal). Daftar peristiwa dipisah ke `webhookEvents.ts`.
- Node strip-types menolak parameter properties (`constructor(public x)`); dihindari di lib yang diuji.

## Batasan / belum
- Tanpa rate limit di aplikasi; API tulis tidak ada; endpoint webhook tidak bisa diedit (hapus + buat ulang), tanpa rotasi secret; tanpa filter per tipe/lokasi di langganan; tanpa pagination `history`; urut API menurut `id` (bukan nomor aset).
- Peristiwa edit data biasa (ubah nama, harga) TIDAK ada; hanya 11 peristiwa di atas. Impor massal membuat satu pengiriman per aset per endpoint.
- Cron Hobby 1x/hari: webhook tidak real-time tanpa Pro / pemanggil luar.
- Kunci API membaca semua (harga, email, telepon personel); tidak ada scope per sumber daya.

## Berikutnya
FASE 3 SELESAI KODE (3A, 3B, 3C). Gerbang yang terus menumpuk: UJI E2E Supabase sungguhan (DEPLOY 5-16) + uji HP scan + cetak. Opsi: mode Update impor, API tulis (RPC dengan service_role perlu varian bertanda org+aktor), pelepasan massal, hitungan dilepas di dashboard, kolom/field kustom di CSV+laporan, kontrak servis berakhir -> email, edit entri servis, master bertingkat + ubah nama, responsif layar kecil, pertanyaan terbuka PRD bagian 10.


---

# Update 24: header menu + profil - 2026-12-21 (selesai kode)
Permintaan (anotasi gambar): menu header jangan berpindah posisi, ada animasi + bayangan saat ganti menu; user jadi ikon profil bulat, tombol keluar digabung.
- `NavTabs.tsx`: lebar slot aktif TETAP 128px (bukan menurut panjang label) -> total lebar menu konstan, tak ada geseran. Transisi lebar/warna/bayangan 300ms, label fade, bayangan kapsul aktif + bayangan wadah, hormati reduced-motion. Perbaiki salah ketik `Wrench` di tab Laporan.
- `Shell.tsx`: header `lg:flex-nowrap`, blok merek lebar tetap 150px (nama org dipotong), klaster kanan `ml-auto`, kolom cari tak lagi melebar saat fokus. Menu kini tetap di posisi yang sama di semua halaman/akun.
- `ProfileMenu.tsx` (klien baru): satu tombol bulat inisial; klik = kartu email, peran, organisasi, tombol Keluar (tutup saat klik luar/Esc). Tombol keluar terpisah dihapus.
- Status: `tsc` bersih, `next build` sukses. BELUM dilihat di browser nyata (cek geser di lebar < 1024px dan HP).

Update 24b: bayangan menu dirapikan. Penyebab tak pas: `overflow-x-auto` memotong bayangan kapsul aktif + bayangan offset ke bawah. Sekarang overflow terlihat di layar lg, bayangan wadah merata (0 0 18px), bayangan kapsul aktif kecil (muat di padding 6px).


---

# Update 25: logo perusahaan + master bertingkat - 2026-12-21 (selesai kode)
Pengguna: Fase 0 sudah (uji E2E dianggap lulus); kerjakan logo + tipe/lokasi bertingkat.

## Logo
- `supabase/migrations/0011_tree_logo.sql` (JALANKAN setelah 0010): CHECK `org_settings.logo_path` harus path org sendiri (`{org_id}/logo/...`); kolom sudah ada sejak 0001.
- `src/lib/logo.ts` (murni): PNG/JPG/WebP saja (SVG/GIF ditolak), maks 1 MB, cek byte awal. `settings/logo.ts` (aksi `uploadLogo`/`removeLogo`, admin saja; objek lama dihapus; gagal simpan = objek baru dihapus lagi). Rute `/org-logo` (RLS, redirect signed URL 300 dtk). Kartu "Logo perusahaan" di `/settings`. Logo tampil di kop `/print/[kind]` dan `/receipt` (di kiri nama org + header).
- Tidak ditambahkan ke Shell/label PDF (sengaja).

## Master bertingkat
- `src/lib/tree.ts` (murni): `flatten` (urut pohon, kedalaman, path; tahan siklus dan induk hilang), `descendantIds`, `canSetParent`, `treeOptions`, `indentLabel`. `src/lib/treeLoad.ts` `treeSelect` = pengganti query dropdown tipe/lokasi/grup (urut pohon, nama menjorok), dipasang di form aset, filter aset, label, check-out, laporan, form personel.
- `/master` ditulis ulang: tiga pohon menjorok; klik baris > Ubah (nama, induk, barcode lokasi) per baris; induk dipilih dari daftar tanpa diri sendiri + turunan; Tambah dengan induk. Hapus ditolak bila punya anak atau masih dipakai (aset / personel; yang soft-delete tak dihitung). Sebelumnya hapus tipe diam-diam mengosongkan tipe semua asetnya (FK set null).
- DB: trigger `tg_tree_no_cycle` pada asset_types, locations, personnel_groups (induk bukan diri sendiri/turunan, maks 50 tingkat) = penjaga walau app dilewati.
- Tes: `tests/tree.test.ts`, `tests/logo.test.ts` (masuk `npm test`, total 23 file); smoke SQL 9n; DB diharapkan = 122. Uji mutasi 6 mutan terdeteksi semua. `docs/DEPLOY.md` bagian 17.

## Bug ditemukan
- CHECK logo awalnya lolos untuk path bukan-uuid (`path_org` mengembalikan NULL, CHECK dengan NULL = lolos). Diperbaiki `coalesce(..., false)`. CATATAN: CHECK `attachments.storage_path` di 0001 punya lubang sama (hanya bisa dieksploitasi admin/manager untuk org sendiri, dan storage policy tetap menolak unggah); belum diperbaiki.

## Status uji (sandbox)
- `npm test` lulus (23 file), `tsc` bersih, `next build` sukses (+ /org-logo), DB Postgres 16: 122=122.
- BELUM: unggah/tampil logo ke Supabase Storage nyata, cetak fisik/PDF dengan logo, tampilan `/master` di browser (details/summary, indentasi, layar kecil).

## Berikutnya
Sisa PRD: tema tampilan, log sistem (halaman), backup/ekspor penuh, seed `label_templates`, mode Update impor, kolom perjanjian di CSV, field kustom di CSV/laporan, kontrak servis berakhir -> email, edit entri servis. Pertanyaan terbuka PRD 10 (nama produk, model bisnis, jumlah, format nomor aset).


---

# Update 26: cocokkan PRD vs kode web (audit baca-saja) - 2026-12-21
Tidak ada kode diubah. Dasar: zip `assetmanager-web (11)`, grep kode + baca PRD penuh.

## Dikonfirmasi belum ada (3 butir pengguna)
- PRD 4.16 tema tampilan: tidak ada (tak ada toggle tema, tak ada `dark:`/`prefers-color-scheme`).
- PRD 4.16 log sistem: tabel `system_log` ada di 0001 tapi TIDAK PERNAH ditulis (tak ada insert) dan tak ada halaman. `/audit` = stocktake, bukan log sistem.
- PRD 4.16 backup/ekspor penuh: hanya `/export/[kind]` untuk `assets`, `personnel`, `vendors` (CSV, ikut filter). Tak ada ekspor penuh per organisasi (servis, riwayat, perjanjian, field kustom, lampiran).
- Seed `label_templates`: tabel kosong, preset A4 di kode (`labelLayout.ts`). Tak ada UI template label kustom / roll (Dymo). PRD 9.1 masih tulis "ditunda ke Fase 1" padahal label sudah jadi: PRD perlu direvisi.

## Belum ada di web, ditemukan tambahan
Pengaturan/admin (4.16):
- Status default check-out/check-in: kolom ada, check-out RPC pakai default, TIDAK ada UI di `/settings`; check-in RPC tidak memakai `default_checkin_status_id` sama sekali.
- Zona waktu tak bisa diubah dari UI (default Asia/Jakarta).
Aset (4.1):
- Form aset tak punya Aset Induk (`parent_asset_id`), Pemilik (`owner_personnel_id`/`owner_group_id`); hanya ada di DB + API.
- Tipe aset: `default_account_code` dan `default_barcode_prefix` ada di DB, tak ada di `/master`.
- Ketik nilai baru di Tipe/Lokasi/Vendor langsung membuat nilai: tidak ada (dropdown biasa).
- Hapus = soft delete tapi tanpa halaman pulihkan.
Personel (4.2):
- Tab Riwayat personel tidak ada (hanya "Aset dipegang").
- Check-out massal dari halaman personel tidak ada (tombol hanya ke `/circulation?tab=in`).
- Cetak barcode lencana personel tidak ada.
- Filter Aktif/Nonaktif/Semua di daftar personel tidak ada.
- `cost_center` grup personel tak ada UI.
Impor (4.10):
- Mode Update (timpa), pemisah/qualifier bebas, nilai picklist baru dibuat otomatis: tidak ada.
Laporan (4.15), `KINDS` hanya 11: assets, loaned, overdue, warranty, audit, history, finance, disposals, service_done/planned/overdue.
- Tidak ada laporan: Daftar Personel, Daftar Vendor, Daftar Aset + Keuangan (per aset), Audit Terlambat/Akan Datang terpisah (cek: ada param `late` di laporan audit), Label barcode sebagai laporan. Jadwal depresiasi = halaman `/depreciation` (ada).
Peran/lain:
- MFA (PRD 7), `recent_values` (opsional), `next-intl`/i18n (teks Indonesia ditulis langsung, belum siap multi-bahasa), super admin platform + paket langganan (PRD 2, opsional Fase 3): tidak ada.
Sudah tercatat di update lama, masih berlaku: lampiran per entri servis, edit entri servis, kontrak servis berakhir -> email/laporan, field kustom di CSV/laporan, kolom perjanjian di CSV, grid kolom untuk personel/vendor, pelepasan massal, hitungan dilepas di dashboard, rate limit + API tulis.

## Sudah ada (cocok PRD)
Impor/ekspor CSV + template, pencarian global, label A4, laporan inti + cetak, lampiran, picklist UI, depresiasi 5 metode, servis, pengingat email, perjanjian pinjam/kontrak servis, struk, field kustom, kolom per user, scan kamera, disposal, template impor, API + webhook, logo, master bertingkat, peringatan servis terlambat saat check-out, paging server-side aset/personel/vendor.

## PRD kadaluarsa (perlu revisi dokumen)
- 9.1: "Uji E2E belum" dan "Seed label_templates ditunda ke Fase 1": Fase 0 dianggap lulus pengguna (update 25), label sudah jadi.
- Banyak "belum diuji ke Supabase sungguhan" di 3.2/3.3: perlu dicek ulang setelah E2E.
- Pertanyaan terbuka bagian 10 (nama produk, model bisnis, jumlah, format nomor aset) belum dijawab.

## Usulan urutan (belum diputuskan)
1. Log sistem (tulis dari RPC/aksi + halaman admin) + tema.
2. Ekspor penuh organisasi (zip CSV semua tabel).
3. UI status default check-out/in + pakai di check-in RPC.
4. Aset induk + pemilik di form aset; default tipe (kode akun, prefix).
5. Personel: riwayat, filter status, check-out massal, barcode lencana.
6. Laporan Daftar Personel/Vendor/Aset+Keuangan.
7. Mode Update impor.


---

# Update 27: log sistem + tema tampilan - 2026-12-21 (selesai kode)
Pengguna: "gas" ke usulan urutan 1 (Update 26). PRD 4.16 dua butir pertama.

## Log sistem
- `supabase/migrations/0012_system_log.sql` (JALANKAN setelah 0011): kolom `client` (User-Agent dari header PostgREST = "mesin") + `ref_id`; fungsi `log_event`; pemicu `tg_system_log` (aset, personel, vendor, tipe, lokasi, grup personel, perjanjian pinjam, kontrak servis), `tg_system_log_member`, `_invite`, `_settings`; RPC `purge_system_log(org, hari)` (admin, minimal 30 hari, penghapusan tercatat).
- Ditulis pemicu DB (SECURITY DEFINER) = tidak bisa dilewati app; klien tetap tak boleh insert/update/delete. Pelaku = `auth.uid()` (nama profil atau email); tanpa pelaku (cron/service_role) tampil "Sistem".
- Jenis: `asset.create/update/delete/restore/dispose/reinstate/purge` (sama untuk personnel, vendor, type, location, group, loan_agreement, service_agreement), `member.add/role/remove`, `invite.create/accept`, `settings.update`, `log.purge`. Nilai ubah data = nomor + nama + `[kolom yang berubah]` (tanpa isi lama/baru, hindari data pribadi di log).
- Sengaja tidak dicatat: hanya `updated_at` berubah; check-out/in, audit, servis di aset (sudah di `asset_history`); seed saat organisasi dibuat; cascade hapus organisasi (dijaga: org + anggota harus ada).
- Halaman `/settings/log` (admin; lainnya dialihkan): filter jenis (6 kelompok), cari nilai/pengguna, rentang tanggal (hari WIB), 50 per halaman, "mesin" diringkas ("Chrome | Windows"), form "Hapus log lama". Tombol di `/settings`.
- `src/lib/systemLog.ts` (murni): `logLabel`, `LOG_GROUPS`, `groupFilter`, `dayBound`, `parseClient`.

## Tema tampilan
- Terang / Gelap / Ikuti sistem, di menu profil (ikon bulat). Cookie `theme` (per browser, bukan per akun; default terang). Server action `setTheme` (`src/app/actions.ts`) + `revalidatePath`.
- `#theme-root` di Shell; kelas `theme-dark` dari cookie (gelap) atau `ThemeSync` (klien; mode sistem ikut perubahan OS) + skrip kecil sebelum cat pertama (tanpa kedip). Gelap hanya di dalam Shell: `/print`, `/receipt`, `/login`, `/onboarding` tetap terang. Logo perusahaan tetap di latar putih (`logo-paper`).
- Cara: blok `.theme-dark ...` di akhir `globals.css` menimpa kelas yang dipakai (bukan variabel Tailwind). Konsekuensi: kelas warna BARU di komponen perlu padanan gelap di blok itu.
- `src/lib/theme.ts` (murni): `normalizeTheme`, `isDarkNow`.

## Bug / catatan saat uji
- Asersi uji pengaturan awalnya salah (`bool_and` atas semua baris `settings.update`, termasuk yang lebih awal); diganti hitung baris yang memuat `report_footer`.
- Dua `.or()` berantai di halaman log (filter jenis + cari) mengandalkan PostgREST menggabung param `or` berulang dengan AND: belum dicoba ke Supabase sungguhan.

## Status uji (sandbox)
- DB Postgres 16: smoke 9o (14 asersi baru, 4 "harus gagal") + `sisa log sistem org A (0)`; `ERROR diharapkan=126, didapat=126` (dulu 122).
- `npm test` lulus (25 file, + `systemLog.test.ts`, `theme.test.ts`), `tsc` bersih, `next build` sukses (+ `/settings/log`), CSS gelap ada di build.
- BELUM: tampilan gelap di browser nyata (semua halaman; kontras), skrip anti-kedip mode sistem, ikon profil di HP, `/settings/log` ke Supabase sungguhan (header `request.headers` terisi? PostgREST `.or` ganda), impor massal membanjiri log (disengaja, 1 baris per aset). Daftar uji: `docs/DEPLOY.md` bagian 18.

## Batasan / belum
- Tema per browser (cookie), belum per akun/organisasi. Warna gelap ditulis tangan, belum ada tema kustom.
- Log tak punya ekspor CSV; login/logout tidak dicatat (tabel `auth` Supabase punya log sendiri); perubahan picklist, label, field kustom, grid, API key, webhook, impor template belum dicatat.
- Log tak punya retensi otomatis (hanya tombol hapus manual admin).

## Berikutnya
Usulan Update 26: (2) ekspor penuh organisasi, (3) UI status default check-out/in + pakai di check-in RPC, (4) aset induk + pemilik, default tipe, (5) personel: riwayat/filter/massal/lencana, (6) laporan Personel/Vendor/Aset+Keuangan, (7) mode Update impor. Gerbang tetap: uji E2E Supabase + browser (sekarang juga tema gelap).


---

# Update 28: kontrol form pakai UI sendiri - 2026-12-21 (selesai kode)
Pengguna (dengan screenshot dropdown Peran di Pengaturan): dropdown, pilihan, tanggal jangan UI bawaan; ikuti design.md.

## Dikerjakan
- Baru: `src/components/Dropdown.tsx`, `DateField.tsx`, `usePopover.ts`, `src/lib/dateUi.ts`, `tests/dateUi.test.ts` (masuk `npm test`).
- Semua `<select>` dan `type="date"` diganti di 17 file (termasuk `Select` di `ui.tsx`, field kustom, ganti organisasi).
- Dropdown: `<select>` asli tetap ada (tersembunyi) untuk submit, required, event change. Kotak cari bila > 8 pilihan, navigasi keyboard.
- DateField: ketik dd/mm/yyyy atau kalender (Senin awal, pilih bulan/tahun, Hari ini, Hapus); nilai terkirim tetap yyyy-mm-dd.
- `globals.css`: gaya `.pop`, kalender, checkbox, radio, tombol pilih file, + padanan tema gelap. `design.md` bagian 4 ditambah aturan.
- Aturan lanjutan: form baru pakai `Dropdown`/`DateField`, jangan `<select>`/`type="date"`.

## Status uji (sandbox)
- `npm test`, `tsc`, `next build` lulus.
- Chromium (halaman uji terpisah, bukan app penuh): required, pilih, kalender, tanggal salah, reset form, keyboard: OK.
- BELUM: halaman app asli (butuh Supabase), tema gelap, HP, Safari/Firefox. Perlu browser dengan Popover API.

## Batasan
- Gelembung validasi input teks biasa masih bawaan browser.
- Tulisan "Tidak ada file yang dipilih" ikut bahasa browser (hanya tombolnya digayakan).

## Diskusi setelah Update 28
- Pengguna tanya arti "(akar)" di Master (Induk). Jawab: tingkat paling atas, tanpa induk.
- Usul (belum diputuskan, kode belum diubah): ganti label jadi "Tanpa induk (paling atas)".

# Update 29: label QR code - 2026-12-21 (selesai kode)
- Pengguna minta kode kotak (QR) selain barcode batang.
- `/labels`: pilihan "Jenis kode": Barcode batang (default) / QR code. QR di kiri, nama + nomor di kanan. Isi QR = nomor aset saja (bukan QRIS/pembayaran, bukan link).
- File: `src/lib/label.ts`, `labels/pdf/route.ts`, `LabelForm.tsx`, `labels/page.tsx`, `tests/label.test.ts`.
- Uji: npm test, tsc, next build lulus; render PDF dicek, QR terbaca decoder zxing. BELUM: cetak fisik + scan kamera HP, scanner gun (harus tipe 2D untuk QR).

## Diskusi: halaman publik saat scan (belum dikerjakan)
- Pengguna: scan QR membuka halaman data aset; orang umum bisa lihat (termasuk servis).
- Rancangan: QR berisi URL https://<domain>/a/<token acak>, bukan nomor aset; halaman tanpa login, hanya kolom aman; migration baru + RPC publik terbatas; admin bisa matikan/ganti token; scanner di app tetap mengenali.
- Jangan tampil publik: harga, keuangan, nama/kontak peminjam, lampiran.
- Label QR dari Update 29 perlu cetak ulang setelah fitur ini jadi.
- Menunggu keputusan: cakupan halaman publik (lihat saja / + lapor kerusakan).

# Update 30: halaman publik saat scan QR - 2026-12-21 (selesai kode)
Keputusan pengguna: orang umum hanya lihat data + status servis (tanpa lapor kerusakan).
- `supabase/migrations/0013_public_asset.sql` (JALANKAN setelah 0012): `assets.public_token` (acak), `assets.public_page` (default AKTIF untuk semua aset), RPC `public_asset(token)` untuk anon.
- Halaman `/a/<token>` tanpa login: organisasi, nama, nomor, tipe, lokasi, merek/model, status, kondisi, ketersediaan, jadwal + 10 riwayat servis. TIDAK: harga/biaya, peminjam/teknisi, no. seri, catatan, lampiran. Anggota yang login dapat tombol "Buka di aplikasi".
- Label QR berisi `<domain>/a/<token>?n=<nomor>`; scanner aplikasi, check-out/in, audit, cari, label mengambil nomor dari link itu.
- Detail aset: buka halaman, aktif/nonaktif, ganti link.
- Env baru `NEXT_PUBLIC_APP_URL` (domain untuk QR). Daftar uji: `docs/DEPLOY.md` bagian 19.
- Label QR dari Update 29 perlu dicetak ulang.
- Uji sandbox: test:db 127/127, npm test, tsc, build lulus; halaman publik dicek di Chromium dengan Supabase tiruan. BELUM: Supabase asli, scan HP dari cetakan.

# Update 31: kolom Aksi di daftar aset - 2026-12-21 (selesai kode)
- Permintaan: tombol aksi di tabel `/assets` (sebelumnya harus klik nama).
- Tombol ikon: Lihat, Ubah (admin/manager), Check-out/in (selain viewer), Cetak label. Aset dilepas: hanya Lihat + Label. Hapus tetap di halaman detail (hindari salah klik).
- File: `src/app/(app)/assets/page.tsx`. Uji: tsc, build, npm test lulus; tampilan belum dicek di app asli.

## Diskusi: multi perusahaan
- Pengguna tanya cara kerja banyak perusahaan (PRD: 1 perusahaan = 1 organisasi, data terpisah org_id + RLS, peran per organisasi).
- Sudah ada: buat organisasi/gabung kode di /onboarding, undang di /settings (kode dikirim manual), pindah via dropdown + Ganti di header (muncul bila > 1).
- Celah: setelah punya 1 organisasi tidak ada tombol ke /onboarding. Usul (belum dikerjakan): menu profil "Tambah / gabung perusahaan".

# Update 32: kartu pilih perusahaan - 2026-12-21 (selesai kode)
- Permintaan: setelah login, bila perusahaan > 1, tampil kartu pilih dulu; bila 1 langsung masuk.
- `/pilih` (baru): kartu nama + peran; admin dapat kartu "Tambah / gabung perusahaan". Menu profil: "Perusahaan" (admin atau > 1) supaya admin dengan 1 perusahaan bisa menambah.
- Pilihan dihapus saat login/keluar. Dropdown + Ganti di header tetap. Tanpa migration.
- File: `src/app/pilih/page.tsx`, `lib/ctx.ts`, `actions.ts`, `login/actions.ts`, `ProfileMenu.tsx`, `Shell.tsx`, `onboarding/page.tsx`.
- Uji: tsc, build, npm test lulus. BELUM dicek di app asli (butuh Supabase).

# Update 33: tema ikon + perbaikan gelap - 2026-12-21 (selesai kode)
- Permintaan (catatan screenshot): tema jadi ikon bulan + bintang, hapus "Sistem", rapikan tema gelap.
- Menu profil: bintang = terang, bulan = gelap. Cookie lama "system" jatuh ke terang. `ThemeSync.tsx` dihapus.
- Bug utama gelap: teks tombol lime (Simpan, Check-out, Catat audit, Unggah) dan pil "Anda" jadi putih di atas lime (tak terbaca). Diperbaiki di `globals.css`; + label/th/warna sisa.
- Uji: audit kontras otomatis 13 halaman di Chromium (data tiruan) tanpa temuan; npm test, tsc, build lulus. BELUM: app asli dengan data nyata, HP, halaman lain (mis. /search, /settings/api tidak bisa dirender dengan data tiruan).
- Login, /pilih, /a, cetak tetap terang (sengaja).

# Update 34: kolom angka tanpa spinner - 2026-12-21 (selesai kode)
Permintaan (anotasi gambar, Pengaturan > Akhir tahun fiskal): kolom isi nomor jangan ada panah scroll atas/bawah; hapus di semua kolom angka.
- `globals.css`: aturan global `input[type="number"]` sembunyikan spinner (WebKit + Firefox `textfield`). Berlaku semua kolom angka (pengaturan, pengingat, label, laporan, log, picklist urutan).
- `src/components/NoWheelNumber.tsx` (klien, dipasang di `layout.tsx`): scroll mouse di kolom angka yang fokus -> blur, nilai tak berubah sendiri.
- `design.md` bagian 4: aturan ditambah.
- Uji: `tsc --noEmit` bersih. BELUM dilihat di browser nyata (Chrome/Firefox/Safari).
- Batasan: validasi min/max tetap bawaan browser; panah keyboard atas/bawah di kolom angka masih mengubah nilai (bawaan browser).

# Update 35: ganti istilah Check-out/in jadi Serah Terima / Pengembalian - 2026-12-21 (selesai kode)
Diskusi: opsi A dipilih pengguna (Serah Terima / Pengembalian, struk = Berita Acara). Hanya label tampilan.
- Tab menu "Serah Terima"; halaman `/circulation` judul "Serah Terima / Pengembalian", tab, tombol "Serah terima sekarang" / "Kembalikan sekarang", pesan sukses "N aset diserahterimakan." / "dikembalikan.".
- Struk jadi "Berita Acara Serah Terima" / "Berita Acara Pengembalian"; tombol "Cetak berita acara"; tautan riwayat "Berita acara".
- Detail aset, daftar aset (tooltip + aria), detail personel, pesan "Lakukan pengembalian dulu." (hapus/lepas/edit aset dipinjam), `ENTRY_LABEL`, label peristiwa webhook di UI, deskripsi laporan riwayat.
- TIDAK diubah: URL `/circulation`, nama RPC `checkout_assets`/`checkin_assets`, `entry_type` `check_out`/`check_in`, nama peristiwa API/webhook `asset.checked_out`/`asset.checked_in` (integrasi tidak pecah), istilah "Dipinjam"/"Terlambat" di laporan/status (pertanyaan 3 belum dijawab; dibiarkan).
- Catatan: baris riwayat lama punya teks `description` "Check-out"/"Check-in" tersimpan di DB (dari RPC 0001); tampilan detail aset memakai `ENTRY_LABEL` sehingga aman, tapi API `history` masih mengirim teks lama. Bisa dirapikan lewat migrasi kecil bila perlu.
- Uji: `tsc` bersih, `npm test` lulus (tes reports disesuaikan). BELUM dilihat di browser.

# Update 36: istilah "dipinjam" jadi "dipakai" - 2026-12-21 (selesai kode)
Permintaan pengguna: istilah dipinjam diganti dipakai. Hanya teks tampilan.
- Peta: dipinjam -> dipakai; Peminjam -> Pemakai; Pinjaman terlambat -> Pemakaian terlambat; Perjanjian pinjam -> Perjanjian pemakaian; "syarat peminjaman" -> "syarat pemakaian"; email pengingat "Anda pinjam" -> "Anda pakai"; login "pinjamkan" -> "serahkan"; laporan "Aset sedang dipinjam" -> "Aset sedang dipakai"; filter daftar aset "Dipakai"; dashboard "Sedang dipakai"; kolom ekspor CSV "Dipinjam" -> "Dipakai".
- Berkas: receipt, dashboard, master/agreements, assets (daftar, detail, dispose, actions), export route, settings/reminders, login, lib reminders/reminderRun/agreements/systemLog/reports, tes terkait, docs/DEPLOY.md.
- Baru: `src/lib/rpcMsg.ts` (murni) memetakan pesan error RPC lama di DB ("sudah dipinjam", "check-in dulu") ke istilah baru saat tampil; dipakai di `circulation/actions.ts` dan `assets/disposal.ts`. `tests/rpcMsg.test.ts` masuk `npm test` (total 27 file).
- TIDAK diubah: nama kolom/RPC/peristiwa (`is_checked_out`, `loan_agreements`, `checkout_assets`, `notify_borrowers`), teks pesan di migrasi SQL lama, nilai seed status aset "Dipinjamkan" (data picklist; org lama sudah punya, bisa diganti nama di /master/picklists; org baru masih dapat "Dipinjamkan"), `docs/PRD-AssetManager-Web.md` (istilah lama), import CSV (tidak memakai kolom "Dipinjam").
- Catatan: jika ada file CSV ekspor lama dengan kolom "Dipinjam", itu hanya kolom info, bukan kolom impor.
- Uji: `tsc` bersih, `npm test` lulus. BELUM dilihat di browser.

# Update 37: hapus panel "Kolom tabel" di daftar aset - 2026-12-21 (selesai kode)
Permintaan (anotasi gambar): panel pilih kolom tidak perlu; data lengkap bisa dilihat lewat ikon aksi (Lihat) di tiap baris.
- Dihapus: `src/components/ColumnsPanel.tsx`, `src/app/(app)/assets/columns.ts` (aksi `saveColumns`/`resetColumns`). `assets/page.tsx` tidak lagi membaca `grid_views`; kolom = standar (Nomor, Nama, Tipe, Lokasi, Status, Dipegang + Aksi). Sort lewat judul kolom tetap jalan.
- TETAP (sengaja): tabel `grid_views` (migrasi 0007) dan `src/lib/gridColumns.ts` + `tests/gridColumns.test.ts` (dipakai untuk kolom standar, sort, `cellText`). Data tersimpan user lama tidak dipakai lagi. Bisa dihapus lewat migrasi nanti kalau mau bersih.
- Efek: Update 18 (2F kolom per user) dibatalkan di UI; field kustom tidak tampil di tabel (hanya di detail aset).
- Uji: `tsc` bersih, `npm test` lulus. BELUM dilihat di browser.

# Update 38: form aset - hapus Kode akun + Kontrak servis, "No. PO" jadi "No. Pembelian" - 2026-12-21 (selesai kode)
Permintaan (anotasi gambar, kartu Keuangan di form aset): hapus Kode akun dan Kontrak servis; label Perjanjian pinjam -> Perjanjian pemakaian (sudah dari Update 36); No. PO -> No. Pembelian.
- `AssetForm.tsx`: Kode akun dan Kontrak servis dihapus; "No. Pembelian" satu baris penuh di bawah Vendor; Perjanjian pemakaian satu kolom.
- `assets/actions.ts` `payload`: `account_code` dan `service_agreement_id` tidak lagi dikirim, jadi nilai lama di DB TIDAK tertimpa kosong saat ubah aset.
- `assets/opts.ts`: tak lagi memuat kontrak servis. Detail aset (`[id]/page.tsx`): baris Kode akun dan Kontrak servis + query-nya dihapus; "No. PO" jadi "No. Pembelian".
- `lib/gridColumns.ts`: kolom "Kode akun" dibuang dari katalog, "No. PO" jadi "No. Pembelian". `lib/import.ts`: kolom impor "Kode Akun" dibuang; "Nomor PO" jadi "Nomor Pembelian" (file CSV lama berjudul "Nomor PO"/"Kode Akun" tidak cocok lagi: pakai template/ekspor terbaru atau pemetaan manual 3B).
- TIDAK diubah: kolom DB (`account_code`, `po_number`, `service_agreement_id`), API (`account_code`, `po_number` tetap dikirim), tabel `service_agreements`, halaman `/master/agreements` bagian "Kontrak servis" (kini tak bisa dipilih di aset = yatim; bisa dihapus bila tak dipakai), PRD.
- Uji: `tsc` bersih, `npm test` lulus. BELUM dilihat di browser.

# Update 39: bayangan tab menu header bulat - 2026-12-21 (selesai kode)
Permintaan (anotasi gambar, tab Vendor saat hover): bayangan dibuat bulat.
- `NavTabs.tsx`: tab hover = lingkaran abu + bayangan lembut merata `0 0 12px` (dulu tanpa bayangan). Tab aktif: bayangan jadi merata `0 0 10px` (dulu offset ke bawah `0 2px 8px -1px`, tampak lonjong/tidak bulat).
- Catatan tafsir: anotasi tak spesifik; dibaca "bayangan hover/aktif harus berbentuk lingkaran". Kalau maksud lain (mis. tanpa bayangan di wadah), kabari.
- Uji: `tsc` bersih. BELUM dilihat di browser.

# Update 40: label hanya QR + keterangan di bawah QR - 2026-12-21 (selesai kode)
Permintaan: keterangan aset di bawah gambar + pilihan tanpa keterangan; hapus "Jenis kode" (semua QR, kode batang tidak berlaku).
- `src/lib/label.ts` ditulis ulang: HANYA QR (isi = link `/a/<token>?n=<nomor>`; aset yang halaman publiknya mati = nomor saja). Barcode batang + `code128Modules` dihapus. QR di atas, keterangan di bawah, blok QR+keterangan dipusatkan di label, huruf dibesarkan sedikit di label besar.
- `Caption`: `none` (tanpa keterangan, QR saja) / `number` (nomor, DEFAULT) / `name` (nomor + nama aset) / `full` (nomor + nama + organisasi). Menggantikan checkbox Nama aset / Nama organisasi. Kalau label kecil bikin QR < 0,25 mm per modul, baris dibuang dari bawah (organisasi, nama, lalu nomor); kalau tetap terlalu kecil = error jelas "Nomor terlalu panjang untuk QR di label ini".
- `LabelForm.tsx`: bagian "Jenis kode" dihapus; radio "Keterangan di bawah QR"; "Garis kotak" tetap. `labels/pdf/route.ts`: selalu QR, baca `caption`. Judul halaman `/labels` jadi "Label QR".
- `tests/label.test.ts`: semua preset x 4 pilihan keterangan, link panjang, error label sempit.
- Verifikasi nyata: PDF dirender 300 dpi, QR dibaca OpenCV = link benar (preset a4-24, keterangan penuh). Tampilan: preset a4-65 otomatis membuang nama bila tak muat.
- Tetap: pemindai kamera aplikasi masih bisa baca Code 128 (label lama yang sudah tercetak). Label QR lama (Update 29, isi nomor saja) tetap terbaca.
- Uji: `tsc` bersih, `npm test` lulus. BELUM: cetak fisik + scan HP, tampilan form di browser.

# Update 41: bingkai scan pada QR label - 2026-12-21 (selesai kode)
Permintaan: bingkai per QR, bentuk seperti foto referensi (empat sudut siku tebal, ujung lengan melengkung, ikon scan).
- `src/lib/label.ts`: `frameCornerPaths(F)` (4 jalur vektor, lengan 25% sisi, tebal 5%, ujung lengkung via kurva kuadrat), digambar `drawSvgPath` hitam. Dengan bingkai, QR + zona sunyi diperkecil jadi 86% sisi bingkai dan dipusatkan; bingkai sebesar blok QR sebelumnya. Cek ukuran modul minimum (0,25 mm) memakai ukuran QR yang sudah diperkecil, jadi label sangat kecil bisa membuang baris keterangan lebih awal.
- Form `/labels`: checkbox "Bingkai scan pada QR" (default AKTIF), "Garis kotak label" tetap. Route baca `frame`.
- Tes: `frameCornerPaths` (4 sudut, titik dalam kotak), semua preset dengan bingkai; QR tetap terbaca OpenCV di preset 24 dan 65 (300 dpi).
- BELUM: cetak fisik + scan HP; bentuk lengkung ujung memakai pendekatan (tidak persis foto).

# Update 42: keterangan label diperkecil + masuk dalam bingkai - 2026-12-21 (selesai kode)
Permintaan: keterangan diperkecil dan ikut di dalam bingkai.
- `src/lib/label.ts`: huruf keterangan diperkecil (nomor 6,5 pt, nama 5,5 pt, organisasi 4,8 pt; dulu 8 / 7 / 5,5; tetap sedikit membesar di label besar). Dengan bingkai aktif, bingkai membungkus QR + keterangan (persegi panjang, tinggi menyesuaikan jumlah baris), keterangan di dalam bingkai dengan jarak ke sudut; blok dipusatkan di label. `frameCornerPaths(W, H)` kini untuk persegi panjang (ukuran lengan mengikuti lebar).
- Bingkai mati: tata letak lama (QR di atas, keterangan di bawah tanpa bingkai), huruf tetap diperkecil. Tanpa keterangan: bingkai hanya QR (persegi).
- Label kecil (65/lembar): baris keterangan dibuang dari bawah bila QR jadi terlalu kecil (aturan lama).
- Uji: `tsc` bersih, `npm test` lulus; QR terbaca OpenCV di preset 24 (penuh), 65 (nomor+nama) dan 24 tanpa keterangan, 300 dpi. BELUM: cetak fisik, scan HP.

# Update 43: istilah "Personel" jadi "Karyawan" - 2026-12-22 (selesai kode)
Permintaan: semua teks "personel" diganti "karyawan".
- Diganti: semua teks tampilan di `src/` (menu, judul, tombol, pesan, label impor/ekspor, log sistem, nama file ekspor `karyawan`), README, design.md, docs/DEPLOY.md, docs/API.md.
- `rpcMsg.ts`: pesan error lama dari DB ("personel ...") tampil sebagai "karyawan"; dipakai juga saat hapus karyawan.
- Impor CSV: judul lama "Nomor Personel" tetap dikenali.
- TIDAK diubah: URL `/personnel`, tabel/kolom DB, API `/api/v1/personnel`, migrasi SQL, PRD, riwayat point.md.
- Catatan: nama daftar pilihan "Status Personel" tersimpan di DB (seed 0001) bisa masih lama bila tampil dari DB.

# Update 44: Master jadi menu kartu (seperti Laporan) - 2026-12-22 (selesai kode)
- `/master`: 6 kartu (Tipe aset, Lokasi, Grup karyawan, Field kustom, Perjanjian dan kontrak, Daftar pilihan).
- Baru `src/app/(app)/master/[kind]/page.tsx` (`types`, `locations`, `groups`): form tambah di kiri, daftar di kanan; aksi tambah/ubah/hapus sama, redirect ke halaman masing-masing.
- Halaman fields/agreements/picklists tidak diubah. Tanpa migrasi.

# Update 45: laporan "Serah terima aset" dan "Pengembalian aset" - 2026-12-22 (selesai kode)
- 2 kartu baru di `/reports` (`handover`, `return`): filter tipe, lokasi, tanggal; cetak/PDF + CSV.
- Kolom: Waktu, Nomor, Nama aset, Karyawan, Jatuh tempo (serah terima saja), Komentar, Oleh. Sumber `asset_history` (`check_out`/`check_in`).
- `reports.ts` (`buildMoves`), `reportData.ts`, halaman laporan. Tanpa migrasi.

# Update 46: foto barang di form aset baru - 2026-12-22 (selesai kode)
- Form `/assets/new`: bagian "Foto barang" (tombol Kamera + Upload gambar, pratinjau, hapus). Opsional, 1 foto.
- Disimpan sebagai lampiran aset (`attachments`, bucket `org-files`), tampil di detail aset "Foto & lampiran". Foto tambahan lewat detail aset.
- Baru: `src/components/PhotoField.tsx`, `src/lib/shrink.ts` (dipakai juga UploadForm). `assets/actions.ts` `savePhoto`. Tanpa migrasi.
- Belum diuji di browser/HP (kamera butuh HTTPS dan izin).

# Update 47: daftar aset tampilan Card / List - 2026-12-22 (selesai kode)
- `/assets`: tombol Card | List (pilihan disimpan cookie `asset_view`, default List).
- Card: foto terbaru aset (ikon bila tak ada), status, nomor, tipe, nama, merek/model/lokasi, pemegang, harga beli, ikon aksi. Urutkan Nomor/Nama.
- `assets/page.tsx`, baru `assets/view.ts`. Tanpa migrasi.

# Update 48: ikon menu header pas di tengah lingkaran hover - 2026-12-22
- `NavTabs.tsx`: `gap-2` hanya di tab aktif. Dulu label tersembunyi tetap makan jarak 8px, ikon geser 4px ke kiri.

# Update 49: pagination nomor di semua daftar menu - 2026-12-24 (selesai kode)
- `ui.tsx` `Pager`: tombol nomor halaman (1 ... 4 5 6 ... 20) + panah; baru `pageOf`, `PER_PAGE` (25).
- Otomatis berlaku: Aset, Karyawan, Vendor (25/hal), Log sistem (50/hal).
- Ditambah: Audit terlambat (dulu maks 100, kini semua), Depresiasi (total tetap dari semua data), Servis, pratinjau Laporan (dulu maks 500), Master tipe/lokasi/grup.
- Belum: Beranda, Field kustom, Perjanjian, Daftar pilihan, Pencarian, API/webhook, Pengingat. Depresiasi masih maks 500 aset.
- Master tree: setelah simpan/hapus kembali ke halaman 1. Tanpa migrasi. Belum diuji di browser.

# Update 50: pemakai aset tampil saat scan QR - 2026-12-24 (selesai kode)
- `/a/[token]`: bagian "Pemakai": nama, jabatan, bagian (grup karyawan), dipakai sejak (tanggal serah terima), jatuh tempo. Hanya saat aset sedang dipakai.
- Migrasi `0014_public_holder.sql` (fungsi `public_asset`). WAJIB dijalankan di Supabase.
- Publik: siapa pun yang scan bisa melihat. Belum diuji ke database.

# Diskusi 2026-12-24: TTD serah terima/pengembalian
- Berita Acara (`/receipt`) sudah ada: kolom TTD pemakai dan petugas, cetak/PDF. TTD tidak dipaksa aplikasi.
- Opsi belum diputuskan: TTD di layar HP, atau unggah scan BA bertanda tangan. Kode tidak diubah.

# Diskusi 2026-12-24: letak Berita Acara
- Ada di link "Cetak berita acara" (setelah transaksi) dan "Berita acara" di Riwayat detail aset.
- Belum ada daftar semua Berita Acara; usul menu daftar (pagination) - menunggu jawaban.

# Update 51: riwayat + TTD lewat scan QR - 2026-12-24 (selesai kode)
- `/a/[token]`: Riwayat serah terima/pengembalian (30 terakhir), tombol Tanda tangan.
- PIN 6 digit per Berita Acara, tampil di halaman BA (tidak ikut tercetak). 5x salah = terkunci. TTD pemakai tampil di BA; petugas tetap TTD manual.
- Migrasi `0015_public_history_sign.sql` WAJIB setelah 0014. Nama pemakai lama terlihat publik.

# Update 52: TTD petugas dihapus - 2026-12-24
- Berita Acara (serah terima dan pengembalian): hanya kolom TTD pemakai. Nama petugas tetap di bagian atas. `src/app/receipt/page.tsx`.

# Diskusi 2026-12-24: TTD tanpa PIN
- Opsi: (1) petugas tekan "Buka TTD", pemakai scan QR & TTD dalam 10 menit (saran); (2) TTD di HP petugas; (3) link sekali pakai via WA; (4) bebas tanpa PIN (tidak disarankan). Menunggu pilihan; kode belum diubah.

# Update 53: tab Riwayat di Serah Terima - 2026-12-24
- PIN TTD tetap dipakai (keputusan).
- `/circulation?tab=log`: daftar Berita Acara serah terima/pengembalian, cari, status TTD, Preview, PDF, pagination. File `components/BaHistory.tsx`. Tanpa migrasi.

# Update 54: Riwayat dipisah - 2026-12-24
- Sub-tab Serah Terima / Pengembalian (dengan jumlah) di `components/BaHistory.tsx`. Tanpa migrasi.

# Update 55: Preview jadi pop up - 2026-12-24
- `components/BaPreview.tsx` (dialog), dipakai di Riwayat. Tanpa migrasi.
