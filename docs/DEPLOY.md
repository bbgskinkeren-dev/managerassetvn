# Panduan setup + deploy (Fase 0)

## 1. Supabase
1. Buat proyek baru. Region: Singapore (ap-southeast-1), dekat Vercel `sin1` dan pengguna Indonesia.
2. SQL Editor: jalankan isi `supabase/migrations/0001_init.sql`, lalu `0002_service.sql`, lalu `0003_reminders.sql`, lalu `0004_agreements.sql` (urut; atau `supabase link` + `supabase db push`).
3. Authentication > URL Configuration:
   - Site URL: URL produksi Vercel.
   - Redirect URLs: `http://localhost:3000/auth/callback`, `https://<domain-vercel>/auth/callback`, dan `https://*-<tim>.vercel.app/auth/callback` untuk preview.
4. Authentication > Providers > Email: untuk uji awal matikan "Confirm email" (atau siapkan SMTP sendiri, SMTP bawaan Supabase dibatasi laju kirimnya).
5. Settings > API: salin Project URL dan anon key. JANGAN pakai service_role di frontend.
6. Storage: bucket `org-files` dibuat oleh migrasi (privat). Cek ada.

## 2. Lokal
```sh
cp .env.example .env.local
npm ci
npm run dev
```
Cek `http://localhost:3000/api/health` -> `{"ok":true,...}`.

## 3. Vercel
1. Import repo GitHub. Framework Next.js terdeteksi, `vercel.json` set region `sin1`.
2. Environment Variables (Production + Preview): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Untuk pengingat email (Fase 2C) tambah, HANYA Production, tanpa awalan NEXT_PUBLIC_: `SUPABASE_SERVICE_ROLE_KEY` (Supabase > Settings > API), `RESEND_API_KEY`, `MAIL_FROM`, `CRON_SECRET` (string acak panjang, mis. `openssl rand -hex 32`). Lihat bagian 8.
3. Deploy, lalu buka `/api/health`.

## 4. CI (GitHub Actions)
`.github/workflows/ci.yml`: job `web` (typecheck, uji depresiasi, build) dan job `db` (Postgres 16: stub Supabase + migrasi + smoke test). Lokal: `npm test`, `npm run typecheck`, `DATABASE_URL=... npm run test:db`.

## 5. Uji manual wajib sebelum tutup Fase 0
- [ ] Daftar user A, buat organisasi "Alfa". Daftar user B, buat "Beta". Pastikan data tidak saling terlihat.
- [ ] A undang C (operator) dan D (viewer) lewat kode undangan; cek hak tiap peran di UI.
- [ ] Operator: check-out dan check-in lewat `/circulation`. Viewer: tombol tulis hilang.
- [ ] Redirect login/logout di URL Vercel produksi dan preview.

## 6. Uji manual Fase 1B (lampiran + laporan)
- [ ] Admin: unggah foto JPG besar (>3 MB) di detail aset; harus diperkecil otomatis dan tampil di grid. Klik = buka tab baru.
- [ ] Unggah PDF, lalu tombol unduh; file harus terunduh dengan nama aslinya.
- [ ] Unggah `.svg`/`.exe`/file ganti nama (mis. exe jadi `.jpg`): harus ditolak dengan pesan jelas.
- [ ] Viewer/operator: tidak ada tombol unggah/hapus; buka `/files/<id>` org lain harus 404.
- [ ] Hapus lampiran: baris hilang dan objek hilang di Storage > org-files.
- [ ] `/reports`: buka tiap 7 laporan; saring tipe/lokasi; cek angka dengan data nyata (terlambat, garansi, nilai buku).
- [ ] Cetak / PDF: A4 landscape, header berulang di tiap halaman, header/footer dari Pengaturan tampil.
- [ ] CSV laporan terbuka benar di Excel (angka tetap angka, tanggal ISO).
- [ ] `/master/picklists`: tambah nilai status baru; ganti nama; ubah urutan; sembunyikan nilai yang dipakai aset lama, buka aset itu > Ubah: nilai tampil "(disembunyikan)" dan simpan tidak mengosongkan kolom.
- [ ] Hapus nilai yang dipakai aset: harus ditolak "Dipakai N data". Hapus nilai tak terpakai: berhasil. Nilai Sistem: tanpa tombol sembunyikan/hapus.
- [ ] Operator/viewer: halaman terbaca, tanpa form tulis.

## 7. Uji manual Fase 2B (servis)
- [ ] Jalankan `0002_service.sql` setelah 0001 (kolom `due_on`, trigger jatuh tempo otomatis).
- [ ] Detail aset > Tambah servis dengan jatuh tempo: muncul "Terjadwal"; "Servis berikutnya" di kartu Data terisi.
- [ ] Jatuh tempo masa lalu: status "Terlambat", tampil di `/service`.
- [ ] Tandai selesai + biaya + jatuh tempo berikutnya: status "Selesai", biaya tertotal, "Servis berikutnya" berpindah.
- [ ] Check-out aset yang servisnya terlambat: berhasil, pesan memuat PERINGATAN servis terlambat.
- [ ] Hapus entri: "Servis berikutnya" ikut dihitung ulang.
- [ ] Laporan: Servis selesai (rentang tanggal), terjadwal, terlambat; angka biaya cocok dengan entri.
- [ ] Operator/viewer: panel servis terbaca tanpa tombol tulis.

## 8. Pengingat email (Fase 2C)
Setup:
1. Resend: buat akun, verifikasi domain pengirim (SPF + DKIM), buat API key. `MAIL_FROM` harus memakai domain terverifikasi, mis. `Asset Manager <noreply@domain-anda.id>`. Tanpa domain terverifikasi Resend hanya mengizinkan kirim ke email akun Anda sendiri.
2. Jalankan `0003_reminders.sql`.
3. Isi env di Vercel (bagian 3), redeploy. `vercel.json` sudah berisi cron `/api/cron/reminders` jam 01:00 UTC (08:00 WIB). Vercel mengirim `Authorization: Bearer $CRON_SECRET` otomatis. Paket Hobby: cron maksimal 1x/hari, cukup.
4. `SUPABASE_SERVICE_ROLE_KEY` MELEWATI RLS. Jangan pernah diberi awalan `NEXT_PUBLIC_`, jangan di-commit.

Aturan kirim:
- Pemakai: tiap pemakai satu email berisi semua aset terlambatnya (jatuh tempo < hari ini, zona waktu org). Diulang tiap N hari (default 7). Karyawan tanpa email valid dilewati.
- Staf (admin + pengelola aset): ringkasan harian (pemakaian terlambat, servis terlambat + X hari ke depan, garansi berakhir dalam Y hari). Tidak dikirim bila kosong. Maks 1 per penerima per hari.
- Maks 300 email atau 45 detik per jalan; sisanya jalan berikutnya. Kirim gagal = tidak dicatat, dicoba lagi besok.

Uji manual:
- [ ] `/settings/reminders` (admin): status server tiga-tiganya "siap".
- [ ] Klik "Kirim email uji ke saya": email masuk (subjek diawali [UJI]). Cek tampilan di Gmail HP.
- [ ] Buat pemakaian terlambat untuk karyawan ber-email (due_date kemarin), aktifkan pengingat, panggil cron manual: `curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/reminders` -> JSON `ok:true`, email pemakai + staf masuk. Tanpa header = 401.
- [ ] Panggil lagi segera: `sent:0`, tidak ada email ganda. Tabel "Terkirim terakhir" terisi.
- [ ] Matikan "Aktifkan": panggilan berikutnya tidak mengirim apa pun untuk org itu.
- [ ] Org lain (user lain): data dan email tidak bocor lintas org.
- [ ] Operator/viewer tidak bisa membuka `/settings/reminders`; manager hanya baca.

## 9. Uji manual Fase 2D (perjanjian pemakaian + kontrak servis)
- [ ] Jalankan `0004_agreements.sql` setelah 0003.
- [ ] `/master` > "Perjanjian dan kontrak" (admin/manager): tambah perjanjian pemakaian (nama + teks), ubah, buka ulang: isi tersimpan, baris baru tetap.
- [ ] Nama perjanjian sama (beda huruf besar) ditolak. Teks > 4096 karakter ditolak.
- [ ] Tambah kontrak servis lengkap (nomor, deskripsi, vendor, tanggal berakhir). Nomor sama ditolak; beberapa kontrak tanpa nomor boleh.
- [ ] Ubah aset: dropdown "Perjanjian pemakaian" dan "Kontrak servis" terisi; simpan; detail aset menampilkan nama + "Lihat teks"; kontrak menampilkan lencana tanggal (merah bila lewat, kuning bila <= 30 hari).
- [ ] Hapus perjanjian/kontrak yang dipakai aset: ditolak, pesan menyebut jumlah aset. Lepas dari aset, hapus lagi: berhasil.
- [ ] Operator/viewer: daftar terbaca, tanpa form tambah/ubah/hapus. User org lain tidak melihat apa pun.

## 10. Uji manual Fase 2H (struk check-out / check-in)
- [ ] Jalankan `0005_receipts.sql` setelah 0004 (tambah `asset_history.due_on`, ganti fungsi `checkout_assets`).
- [ ] Beri satu aset sebuah perjanjian pemakaian (teks tidak kosong). `/circulation` > Check-out 2 aset (satu ber-perjanjian, satu tidak) ke satu karyawan dengan jatuh tempo. Muncul tombol "Cetak struk".
- [ ] Struk terbuka di tab baru: header organisasi, pemakai + nomor, tanggal, petugas, tabel aset (nomor, nama, no. seri, jatuh tempo, lokasi), teks perjanjian DI ATAS kolom tanda tangan, dua kolom tanda tangan. Cetak A4 portrait: muat satu halaman, tombol tidak ikut tercetak.
- [ ] Dua aset dengan perjanjian SAMA: teks tampil sekali. Dua perjanjian beda: tampil dua, masing-masing bernama.
- [ ] Check-in massal aset dari dua karyawan berbeda: tombol struk membuka dua struk (satu per karyawan, tiap struk satu halaman). Struk check-in tanpa jatuh tempo dan tanpa teks perjanjian.
- [ ] Detail aset > Riwayat: entri Check-out/Check-in punya tautan "Struk" (cetak ulang). Jatuh tempo pada struk lama tetap sama walau aset sudah dikembalikan.
- [ ] Struk check-out yang dibuat SEBELUM migrasi 0005: kolom jatuh tempo tampil "-" (wajar).
- [ ] URL struk dengan `at` ngawur atau `k` salah: 404. User org lain membuka URL struk org A: 404 (RLS).
- [ ] Viewer tidak ada tombol check-out, jadi tidak ada struk baru; boleh membuka URL struk.

## 11. Uji manual Fase 2E (field kustom)
- [ ] Jalankan `0006_custom_fields.sql` setelah 0005.
- [ ] `/master/fields` (admin/manager): pilih tipe, tambah field jenis Teks, Angka, Tanggal, Ya/Tidak, Daftar pilihan (pilihan satu per baris). Satu dibuat "Wajib".
- [ ] Nama sama (beda huruf besar) di tipe yang sama ditolak. Daftar pilihan kosong ditolak. Field ke-31 di satu tipe ditolak.
- [ ] Field di tipe induk muncul di tipe anak sebagai "Diwarisi" (hanya baca) dan ikut tampil di form aset tipe anak.
- [ ] `/assets/new`: bagian "Data kustom" muncul setelah tipe dipilih dan berganti saat tipe diganti; tanpa tipe tidak ada bagian itu. Field wajib kosong -> pesan error, aset tidak tersimpan. Angka `1.500,5` dan `1500.5` sama-sama diterima.
- [ ] Simpan, buka detail: kartu "Data kustom" memuat nilai (Ya/Tidak, tanggal dd/mm/yyyy, angka id-ID). Buka Ubah: nilai terisi lagi.
- [ ] Ganti tipe aset ke tipe lain lalu balik: nilai field tipe awal tidak hilang. Field tipe lain tidak ikut tersimpan.
- [ ] Hapus field: hilang dari form dan detail. Hapus tipe: field ikut terhapus.
- [ ] Operator/viewer: tidak bisa membuka form tambah/ubah field (tampil baca saja). User org lain tidak melihat field.

## 12. Uji manual Fase 2F (kolom daftar aset per user)
- [ ] Jalankan `0007_grid_views.sql` setelah 0006.
- [ ] `/assets` > "Kolom tabel": tampilan awal = Nomor, Nama, Tipe, Lokasi, Status, Dipegang. Centang Merek dan Harga beli, beri urutan angka, simpan: tabel memakai kolom + urutan itu. Pesan "Kolom disimpan."
- [ ] Kolom Nama tidak bisa dimatikan (centang terkunci). Mencentang semua lalu simpan: semua tampil, tabel bisa digeser ke samping.
- [ ] Buat field kustom (2E), buka "Kolom tabel": muncul "<nama> (kustom)". Centang, simpan: kolom menampilkan nilai (Ya/Tidak, tanggal dd/mm/yyyy, angka id-ID). Hapus field itu: kolom hilang sendiri, tidak error.
- [ ] Klik judul kolom berpanah (Nomor, Nama, Merek, Harga beli, ...): urut naik, klik lagi: turun. Filter (cari, tipe, lokasi, status) dan halaman tetap terbawa. Kolom Tipe/Lokasi/Status/kustom tidak bisa diurut (judul bukan tautan).
- [ ] Pindah ke halaman 2: urutan tetap. Kolom yang dimatikan tidak bisa dipaksa lewat URL (`?sort=brand` saat Merek tidak tampil -> urut nomor).
- [ ] "Kembalikan standar": kembali ke 6 kolom awal.
- [ ] Dua user di organisasi sama: pilihan kolom tidak saling mengganggu. Ganti organisasi: tampilan terpisah (default lagi).
- [ ] Viewer/operator boleh mengatur kolom sendiri.

## 13. Uji manual Fase 2G (scan barcode kamera)
Tanpa migrasi baru. Wajib HTTPS (Vercel otomatis) atau `localhost`; di HTTP biasa kamera diblokir browser.
- [ ] HP (Chrome Android dan Safari iOS): `/circulation` > tombol "Scan kamera". Browser minta izin kamera; setelah diizinkan kamera belakang menyala.
- [ ] Arahkan ke stiker label hasil cetak 1B (Code 128): nomor masuk textarea, bunyi bip + getar, daftar "+ nomor" tampil. Kamera tetap menyala; scan stiker kedua: ikut ditambahkan.
- [ ] Scan stiker yang sama terus-menerus: tidak ada baris ganda (jeda 1,5 dtk; nomor yang sudah ada diberi pesan "sudah ada di daftar").
- [ ] Tekan "Selesai" / Esc / tombol X: kamera mati (lampu kamera padam). Buka lagi: jalan normal.
- [ ] Tolak izin kamera: pesan jelas, halaman tidak rusak, input manual tetap bisa dipakai.
- [ ] `/audit`: sama seperti check-out; lalu "Catat audit" memproses semua nomor hasil scan.
- [ ] Header (ikon scan di samping kolom cari): scan satu stiker aset -> langsung buka detail aset itu. Scan QR/barcode asing -> halaman pencarian "tidak ada hasil".
- [ ] `/assets/new`: "Scan nomor dari stiker" mengisi kolom Nomor aset lalu menutup kamera.
- [ ] Label kecil (65/lembar): coba dari jarak dekat (~10-15 cm); barcode sangat rapat sulit dibaca kamera HP, itu batas fisik label.
- [ ] Layar kecil 320/375 px: modal muat, tombol Selesai terlihat.
- [ ] Viewer: tombol scan di audit tersembunyi; check-out/in sudah menampilkan pesan peran (tanpa form).

## 14. Uji manual Fase 3A (pelepasan aset)
- [ ] Jalankan `0008_disposal.sql` setelah 0007 (tambah `assets.disposed_on`, tabel `asset_disposals`, RPC `dispose_asset` + `reinstate_asset`, ganti `checkout_assets` dan `add_audit`).
- [ ] Detail aset (admin/manager): tombol "Lepas aset" muncul. Aset yang sedang dipakai: tombol tidak ada; buka `/assets/<id>/dispose` langsung -> dialihkan dengan pesan "masih dipakai".
- [ ] Form: nilai buku hari ini tampil (aset tanpa harga beli: "Tidak diketahui"). Pilih Dijual, harga jual `1.500.000`, biaya `50.000`, pembeli: simpan. Detail aset menampilkan banner "Dilepas", harga jual Rp 1.500.000 (BUKAN 1.500), biaya, nilai buku, untung/rugi.
- [ ] Metode Dihibahkan + harga jual terisi: ditolak dengan pesan. Tanggal besok: ditolak. Biaya negatif: ditolak.
- [ ] Aset dilepas: tombol Check-out/Ubah/Lepas hilang; panel servis tidak bisa tambah. `/circulation` check-out nomor itu: ditolak "sudah dilepas". `/audit`: nomor itu masuk daftar "tidak ditemukan".
- [ ] `/assets` default tidak menampilkan aset dilepas; filter "Dilepas" menampilkannya. Dashboard tidak menghitungnya. `/depreciation`, `/service`, laporan Daftar aset / Garansi / Ringkasan keuangan tidak memuatnya.
- [ ] Laporan "Aset dilepas" (rentang tanggal): baris, total, untung/rugi benar; CSV dan cetak jalan. Riwayat aset menampilkan entri "Dilepas".
- [ ] "Batalkan pelepasan": aset aktif lagi, catatan hilang, riwayat mencatat "Pelepasan dibatalkan". Bisa dilepas ulang.
- [ ] Operator/viewer: tidak ada tombol; memanggil RPC langsung ditolak. User org lain tidak melihat catatan.


## 15. Uji manual Fase 3B (template impor tersimpan)
- [ ] Jalankan `0009_import_templates.sql` setelah 0008 (tabel `import_templates`).
- [ ] `/import` (admin/manager): pilih CSV dengan judul kolom asing (mis. `Kode,Barang,Harga (Rp)`). Panel "Pemetaan kolom" muncul, tiap field punya dropdown berisi judul file + contoh isi baris pertama. Pilih Kode -> Nomor Aset, Barang -> Nama, Harga (Rp) -> Harga Beli. Klik "Periksa dulu": baris terbaca benar, kolom tak dipetakan muncul di "Kolom diabaikan".
- [ ] File dengan judul = template unduhan/hasil ekspor: terpetakan otomatis tanpa disentuh.
- [ ] Isi nama, "Simpan template": pesan "disimpan"; template muncul di dropdown dan di kartu "Template pemetaan". Simpan lagi nama sama (huruf besar beda) = pesan "diganti", jumlah tetap.
- [ ] Buka file lain, pilih template: pemetaan terisi. File yang kehilangan satu judul: peringatan kuning daftar judul hilang; kalau dibiarkan terpetakan lewat server -> fatal "Kolom ini tidak ada di file".
- [ ] Judul file ber-UTF-8 dan Windows-1252 (Excel lama, ada huruf beraksen) terbaca sama di dropdown dan saat periksa/impor. Judul kolom dobel di file: dropdown tampil sekali.
- [ ] Tidak memetakan kolom wajib (Nama): "Periksa dulu" fatal "belum dipetakan". Satu judul dipakai dua field: pesan "dipakai dua kali".
- [ ] Hapus template dari kartu: hilang dari dropdown. Template 21 untuk satu jenis data: ditolak (maks 20).
- [ ] Operator/viewer: halaman hanya menampilkan pesan "Hanya Admin dan Pengelola"; tidak bisa simpan/hapus. User org lain tidak melihat template.
- [ ] Impor penuh (bukan cuma periksa) memakai pemetaan: baris masuk, harga `15.000.000` jadi 15 juta.

## 16. Uji manual Fase 3C (API publik + webhook)
Env: `SUPABASE_SERVICE_ROLE_KEY` dan `CRON_SECRET` (sudah ada dari 2C). Tanpa env baru. Detail pemakaian: `docs/API.md`.
- [ ] Jalankan `0010_api_webhooks.sql` setelah 0009.
- [ ] `/settings/api` (admin; role lain dialihkan). Buat kunci "Uji": kunci `amk_...` tampil sekali, tombol Salin jalan; muat ulang halaman: hanya prefiks tampil.
- [ ] `curl -H "Authorization: Bearer <kunci>" https://<domain>/api/v1/me` -> organisasi benar. Tanpa header / kunci salah = 401. `/api/v1/assets?limit=2` -> 2 baris + `next_cursor`; pakai cursor -> halaman berikut tanpa tumpang tindih. `POST` -> 405.
- [ ] Aset terhapus tidak muncul; dilepas muncul hanya dengan `disposed=any`. `/assets/<nomor>` dan `/assets/<uuid>` sama. Kunci org lain tidak melihat data org ini.
- [ ] Cabut kunci: panggilan berikutnya 401 segera. Kunci berumur 30 hari tampil tanggal berakhir. "Terakhir dipakai" terisi.
- [ ] Endpoint webhook: pakai https://webhook.site (URL unik). URL `http://`, `https://localhost`, `https://10.0.0.1` ditolak dengan pesan. Tambah endpoint, salin secret.
- [ ] "Kirim uji": webhook.site menerima `webhook.test` bertanda tangan; verifikasi HMAC dengan contoh di API.md cocok. Status di antrean = terkirim.
- [ ] Buat aset, check-out, check-in, pindah lokasi, ubah status, selesaikan servis, lepas aset, hapus aset: tiap kejadian masuk antrean (menunggu). "Jalankan antrean sekarang": semua terkirim, isi JSON benar (nama karyawan, lokasi, dst).
- [ ] Endpoint dimatikan: kejadian baru tidak masuk antrean. Endpoint dengan URL tak ada (mis. https://tidak-ada.example.invalid): gagal, status "menunggu" dengan jadwal ulang; setelah habis percobaan "gagal" + tombol "Kirim ulang".
- [ ] Panggil `curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/webhooks` -> JSON `ok:true`. Tanpa header 401.
- [ ] Operator/viewer/manager tidak melihat tombol "API dan webhook" dan tidak bisa membuka `/settings/api`.
- [ ] Impor CSV 20 aset dengan endpoint `asset.created` aktif: 20 pengiriman masuk antrean, semua terkirim.

## 17. Uji manual: logo perusahaan + master bertingkat
- [ ] Jalankan `0011_tree_logo.sql` setelah 0010.
- [ ] `/settings` (admin): kartu "Logo perusahaan". Unggah PNG: pratinjau tampil. File .svg / .gif / > 1 MB / .png palsu (isi bukan PNG) ditolak dengan pesan. Ganti logo: yang lama hilang dari Storage (bucket org-files, folder `<org_id>/logo/`). "Hapus logo": kartu kembali "Belum ada logo".
- [ ] Laporan > Cetak / PDF, dan struk check-out: logo tampil di kiri nama organisasi, ikut tercetak. Tanpa logo: tampilan seperti semula.
- [ ] Manager dan operator tidak melihat kartu logo. Admin org lain tidak melihat logo org ini.
- [ ] `/master`: tiga daftar tampil bertingkat (anak menjorok, urut nama). Tambah "Laptop" (akar), tambah "Gaming" dengan induk Laptop: tampil di bawah Laptop.
- [ ] Klik baris > Ubah: ganti nama, ganti induk (daftar induk tidak memuat dirinya dan turunannya). Pindahkan "Laptop" ke bawah tipe lain: seluruh cabang ikut pindah.
- [ ] Coba jadikan induk = turunan sendiri lewat URL/form palsu: ditolak ("Induk tidak boleh diri sendiri, turunannya...").
- [ ] Hapus tipe yang punya anak: ditolak "Masih punya N anak". Hapus tipe/lokasi/grup yang dipakai aset/karyawan: ditolak "Masih dipakai N ...". Yang kosong terhapus.
- [ ] Dropdown tipe/lokasi di form aset, filter aset, label, laporan, check-out, grup di form karyawan: urut pohon, anak menjorok dengan tanda "-".
- [ ] Lokasi: ubah barcode lewat Ubah, tampil di baris. Barcode dobel ditolak.
- [ ] Viewer/operator: daftar tampil, tanpa tombol Ubah/Tambah.

## 18. Uji manual: log sistem + tema tampilan
- [ ] Jalankan `0012_system_log.sql` setelah 0011. `npm run test:db` harus `ERROR diharapkan=126, didapat=126`.
- [ ] Admin: `/settings` > tombol "Log sistem" (`/settings/log`). Manager/operator/viewer tidak melihat tombol; buka URL langsung = dialihkan ke `/settings`.
- [ ] Buat aset baru: baris "Aset dibuat" muncul (nomor + nama, pengguna = nama/email, mesin = mis. "Chrome | Windows"; arahkan kursor ke mesin untuk User-Agent penuh). Kolom mesin kosong ("-") berarti header tak sampai ke DB: catat saja, bukan galat.
- [ ] Ubah catatan aset: "Aset diubah" dengan nama kolom di kurung siku, mis. `[notes]`. Simpan tanpa mengubah apa pun: tidak ada baris baru.
- [ ] Check-out, check-in, audit, servis: TIDAK menambah baris log (sudah di riwayat aset). Hapus aset: "Aset dihapus". Lepas aset: "Aset dilepas".
- [ ] Ubah peran anggota, undang email, terima undangan, keluarkan anggota: baris `Anggota ...` / `Undangan ...`. Ubah tahun fiskal/prefix: "Pengaturan diubah".
- [ ] Impor CSV 10 aset: 10 baris "Aset dibuat" (disengaja, satu per baris). Pakai "Hapus log lama" bila terlalu ramai.
- [ ] Filter jenis, cari (nomor aset / nama pengguna), rentang tanggal (hari WIB), halaman 2 (50 baris per halaman) bekerja bersama.
- [ ] "Hapus log lama": isi 10 ditolak; isi 90 menghapus yang lebih tua dari 90 hari; baris "Log dihapus permanen" tercatat.
- [ ] Aksi dari cron/API (mis. pengingat) tampil dengan pengguna "Sistem".
- [ ] Tema: klik ikon profil > bintang (terang) / bulan (gelap). Pilihan bertahan setelah muat ulang dan pindah halaman; bertahan per browser (cookie), bukan per akun.
- [ ] Mode Gelap, cek satu per satu: beranda, daftar aset, form aset, detail aset, karyawan, vendor, check-out/in, audit, depresiasi, servis, laporan (layar), label, master, pengaturan, log, modal scan kamera, menu profil. Cari teks yang tak terbaca (gelap di atas gelap) atau kotak putih yang tertinggal; catat halamannya.
- [ ] Mode Gelap: `/print/...` (cetak laporan), `/receipt`, `/login` tetap terang (sengaja). Logo perusahaan di `/settings` tetap di atas latar putih.
- [ ] HP (lebar 360-420 px): menu profil tidak terpotong, tiga tombol tema muat.

## 19. Halaman publik saat scan QR
- [ ] Jalankan `0013_public_asset.sql` di Supabase (setelah 0012), baru deploy kode.
- [ ] Jalankan `0014_public_holder.sql` di Supabase (setelah 0013).
- [ ] Jalankan `0015_public_history_sign.sql` di Supabase (setelah 0014).
- [ ] Set env `NEXT_PUBLIC_APP_URL` di Vercel = domain produksi, lalu redeploy.
- [ ] Cetak 1 label QR, scan pakai kamera HP tanpa login: data ringkas + servis tampil; harga dan pemakai tidak ada.
- [ ] Detail aset: Nonaktifkan = link kosong; Ganti link = label lama mati.
- [ ] Scan label yang sama lewat tombol scan di aplikasi (check-out/in, audit, cari) = terbaca nomor aset.
