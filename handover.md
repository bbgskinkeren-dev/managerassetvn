# handover.md - assetmanager-web
Catatan serah-terima antar sesi/akun. Detail lengkap per update ada di `point.md`; PRD di `docs/PRD-AssetManager-Web.md`.

## Ringkas proyek
Rebuild web (Next.js 15 + TypeScript + Supabase + Vercel, UI Bahasa Indonesia) dari aplikasi desktop Asset Manager 2025 Enterprise. Multi-organisasi (RLS per `org_id`), peran admin/manager/operator/viewer. Mulai dari data kosong (tanpa migrasi Firebird).

## Cara lanjut di akun lain
1. Unduh `assetmanager-web.zip` + `point.md` + `handover.md`, ekstrak, baca `point.md` (update terakhir paling bawah).
2. `npm ci`, isi `.env.local` (lihat `.env.example`), jalankan migrasi `supabase/migrations/0001..0012` berurutan di Supabase.
3. Cek: `npm test`, `npx tsc --noEmit`, `npm run build`, `npm run test:db` (butuh Postgres; harus `ERROR diharapkan=126, didapat=126`).

## Migrasi (jalankan berurutan)
0001 init, 0002 service, 0003 reminders, 0004 agreements, 0005 receipts, 0006 custom_fields, 0007 grid_views, 0008 disposal, 0009 import_templates, 0010 api_webhooks, 0011 tree_logo, **0012 system_log (baru 2026-12-21)**.

## Riwayat perubahan sesi (terbaru di atas)
### 2026-12-22: ikon menu header ditengahkan (point.md Update 48)
### 2026-12-22: view Card/List di daftar aset (point.md Update 47)
- `assets/view.ts`, `assets/page.tsx`. Tanpa migrasi.
### 2026-12-22: foto barang di form aset baru (point.md Update 46)
- `PhotoField`, `savePhoto`. Tanpa migrasi.
### 2026-12-22: laporan serah terima + pengembalian (point.md Update 45)
- `buildMoves` di `lib/reports.ts`. Tanpa migrasi.
### 2026-12-22: Master jadi menu kartu (point.md Update 44)
- `/master` = menu; baru `master/[kind]/page.tsx`. Tanpa migrasi.
### 2026-12-22: "Personel" jadi "Karyawan" (point.md Update 43)
- Hanya teks tampilan + dokumen; URL/DB/API tetap. Tidak ada migrasi baru.
### 2026-12-21 (sesi 2): log sistem + tema tampilan (point.md Update 27)
- Baru: `supabase/migrations/0012_system_log.sql`, `src/lib/systemLog.ts`, `src/lib/theme.ts`, `src/components/ThemeSync.tsx`, `src/app/(app)/settings/log/page.tsx`, `tests/systemLog.test.ts`, `tests/theme.test.ts`, smoke 9o di `supabase/tests/10_smoke.sql`.
- Diubah: `src/app/actions.ts` (`setTheme`), `src/app/(app)/layout.tsx`, `src/components/Shell.tsx`, `src/components/ProfileMenu.tsx`, `src/app/globals.css` (blok `.theme-dark`), `src/app/(app)/settings/page.tsx` (tombol Log sistem, kelas `logo-paper`), `package.json` (script test), `docs/DEPLOY.md` (bagian 18), `docs/PRD-AssetManager-Web.md` (status 4.16, draft 2.2), `point.md`.
- Harus dilakukan pengguna: jalankan 0012 di Supabase; uji manual DEPLOY bagian 18 (terutama tampilan gelap di browser nyata).
### 2026-12-21 (sesi 1): audit PRD vs kode (point.md Update 26)
- Tanpa perubahan kode. Daftar fitur PRD yang belum ada ada di Update 26 beserta usulan urutan.

## Gerbang yang masih terbuka
- Uji E2E ke Supabase + Vercel sungguhan (DEPLOY bagian 5-18), uji HP (scan kamera), cetak fisik label/struk, tampilan gelap.
- Pertanyaan terbuka PRD bagian 10: nama produk, model bisnis, jumlah user/aset, format nomor aset.

### 2026-12-24: pagination nomor (point.md Update 49)
- `components/ui.tsx` + halaman audit, depreciation, service, reports/[kind], master/[kind]. Tanpa migrasi. Perlu uji browser.

### 2026-12-24: pemakai di halaman scan QR (point.md Update 50)
- `supabase/migrations/0014_public_holder.sql` (jalankan di Supabase), `src/app/a/[token]/page.tsx`.

### 2026-12-24: riwayat + TTD via QR (point.md Update 51)
- Migrasi `0015`, `src/app/a/[token]/{page,SignPad,actions}`, `src/app/receipt/page.tsx`. Belum diuji di Supabase asli/HP.

### 2026-12-24: kolom TTD petugas dihapus (point.md Update 52)
- `src/app/receipt/page.tsx`. Tanpa migrasi.

### 2026-12-24: tab Riwayat Serah Terima (point.md Update 53)
- `components/BaHistory.tsx`, `circulation/page.tsx`. Belum diuji di browser.

### 2026-12-24: sub-tab Riwayat (point.md Update 54)
- `components/BaHistory.tsx`, `circulation/page.tsx`.

### 2026-12-24: preview pop up (point.md Update 55)
- `components/BaPreview.tsx`, `components/BaHistory.tsx`.
