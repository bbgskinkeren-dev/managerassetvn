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

