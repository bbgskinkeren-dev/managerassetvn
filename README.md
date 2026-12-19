# Manajemen Aset Web

Next.js 15 (App Router, TypeScript) + Supabase (Postgres, Auth, RLS) + Tailwind. Antarmuka Indonesia, banyak organisasi.
Dokumen: `docs/PRD-AssetManager-Web.md`, `design.md`, `point.md`.

## Jalankan lokal
```sh
cp .env.example .env.local     # isi URL + anon key Supabase
npm install
npm run dev
```

## Database
1. Buat proyek Supabase.
2. Jalankan `supabase/migrations/0001_init.sql` (SQL Editor atau `supabase db push`).
3. Auth > URL Configuration: tambahkan `http://localhost:3000/auth/callback` dan URL Vercel + `/auth/callback`.
4. Uji skema (opsional, perlu PostgreSQL lokal): lihat `supabase/tests/`.

## Deploy Vercel
Import repo, set env `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`, deploy.

## Impor / ekspor CSV
Menu Aset, Personel, Vendor punya tombol Ekspor CSV dan Impor. Halaman `/import` memuat template dan aturan file.

## Label barcode
Menu Aset > Label (atau Cetak label di detail aset) membuat PDF Code 128 untuk kertas A4. Cetak di skala 100%.

## Uji (depresiasi, csv, impor, label)
```sh
npm test
```

## Status
Lihat `point.md`.
