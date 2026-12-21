# design.md - Manajemen Aset Web

Sumber gaya: proyek UI `e_catalog_elektronik` (ElectroPulse). Bahasa visual dipakai ulang: shell bento, navy + lime, menu pil yang "berubah bentuk". Isi produk (katalog elektronik, Unsplash, data contoh) TIDAK dibawa.

## 1. Prinsip
1. Satu shell besar (rounded 32px) di atas latar abu, isi berupa kartu bento putih rounded 24px.
2. Navy sebagai warna aksi utama, lime sebagai aksen/pembeda (hanya 1 fokus per area).
3. Bahasa Indonesia, angka `id-ID`, mata uang Rp, tanggal dd/mm/yyyy, zona WIB.
4. Tanpa gambar eksternal. Ikon: `lucide-react`. Font: Plus Jakarta Sans (400-800).
5. Responsif: kolom bento jadi satu kolom di bawah `lg`; tabel scroll horizontal di dalam kartu.
6. Aksesibel: fokus terlihat (outline 3px teal), `aria-current` pada menu aktif, `role=alert/status` pada pesan, hormati `prefers-reduced-motion`.

## 2. Token (tailwind.config.ts)
| Token | Hex | Pakai |
|---|---|---|
| brand-navy | #11224D | teks utama, tombol utama, logo |
| brand-navyHover | #1B3168 | hover tombol navy |
| brand-teal | #1A88B8 | gradien hero, fokus |
| brand-mint | #5FD39D | indikator tersedia |
| brand-lime | #E2F952 | aksen, tombol CTA sekunder, badge |
| brand-ice | #DCF0FF | kartu info |
| brand-shell | #F3F5F8 | latar shell, input, sel dalam kartu |
| brand-outer | #E2E6EC | latar halaman |
| brand-muted | #64748B | teks sekunder, label |
| brand-border | #E5E9F0 | garis |

Radius: kartu `24px` (`rounded-bento`), shell `32px` (`rounded-shell`), tombol/input pil/`xl`. Bayangan shell: `0 25px 60px rgba(16,33,75,.12)`.
Animasi: `slideUp` 0.4s `cubic-bezier(.16,1,.3,1)` saat halaman muncul.

## 3. Tipografi
Plus Jakarta Sans. Judul halaman `text-2xl font-extrabold`; judul kartu `text-base font-bold`; label form `text-[11px] uppercase tracking-wider font-bold text-brand-muted`; badge `text-[10px] font-bold`.

## 4. Komponen (kelas di `globals.css`)
Aturan: kolom angka (`type="number"`) tanpa panah naik/turun (CSS global) dan scroll mouse tidak mengubah nilai (`NoWheelNumber` di layout).

| Kelas | Gaya |
|---|---|
| `.card` | putih, radius 24, border slate-100, shadow-sm, padding 20 |
| `.card-ice` | latar brand-ice untuk catatan/info |
| `.btn-navy` | tombol pil navy, teks putih |
| `.btn-lime` | pil lime, teks navy (aksi utama operasional: check-out/in, audit) |
| `.btn-ghost` | pil putih + border |
| `.btn-danger` | pil merah muda (hapus) |
| `.input` | tinggi 40, latar shell, radius xl |
| `.pill` | badge bulat; nada: slate, lime, amber, rose, sky, emerald |
| `.th` / `.td` | sel tabel; header kapital kecil |

Komponen React: `Flash` (pesan ok/err), `PageHead`, `Field`, `Select`, `Pill`, `Empty`, `Stat`, `Pager`, `Shell`, `NavTabs`.

### Kontrol form (tanpa UI bawaan browser)
- Pilihan: `Dropdown` (bukan `<select>`); `Select` di `ui.tsx` memakainya. Panel radius 16, item terpilih navy + centang, kotak cari bila > 8 pilihan.
- Tanggal: `DateField` (bukan `type="date"`): ketik dd/mm/yyyy atau kalender; hari ini = lime, terpilih = navy.
- Checkbox, radio, tombol pilih file: digayakan global di `globals.css`.
- Panel mengambang memakai kelas `.pop` + hook `usePopover`.

## 5. Shell dan navigasi
- Header: logo bulat navy (ikon petir lime) -> nama organisasi (xl+) -> **menu pil** -> ganti organisasi -> pil pengguna navy -> tombol keluar.
- Menu pil: item aktif = pil navy + ikon lime + label; item lain = lingkaran putih 42px berikon (label di `title`). Di layar sempit menu scroll horizontal.
- Item menu: Beranda, Aset, Personel, Vendor, Check-out/in, Audit, Depresiasi, Master, Pengaturan (disembunyikan untuk Pembaca).

## 6. Pola halaman
- **Beranda (bento 4/4/4):** kartu hero gradien navy->teal dengan cincin lime + jumlah aset + tombol "Tambah Aset"; kartu ringkasan (4 stat); daftar "Terlambat dikembalikan"; tabel aktivitas terbaru lebar penuh.
- **Daftar (Aset/Personel/Vendor):** kartu filter di atas (cari + filter), kartu tabel, pager di bawah (25 per halaman).
- **Detail aset:** 3 kartu: Data (4) / Keuangan (3) / Riwayat (5). Aksi di header: Check-in/out (lime), Ubah, Hapus.
- **Form:** 2 kartu (Data 7 kolom, Keuangan 5 kolom), tombol simpan navy di bawah.
- **Sirkulasi/Audit:** kolom scan = textarea monospasi, fokus otomatis, satu nomor per baris (cocok keyboard-wedge).
- **Depresiasi:** tabel semua aset berdata lengkap (kiri), jadwal tahunan/bulanan aset terpilih (kanan).
- **Login/Onboarding:** shell tunggal, kiri hero, kanan form.

## 7. Status warna
Terlambat = rose; hampir/perlu perhatian = amber; tersedia/aktif = emerald; informasi/status = sky; "Anda"/baru = lime; netral = slate.

## 8. Yang sengaja tidak dibawa dari UI contoh
Notifikasi dan pengaturan palsu, avatar Unsplash, panel showroom/bundling/komparasi, cetak brosur, tombol demo tanpa backend, Tailwind CDN (diganti build Tailwind), `switchTab` JS (diganti routing Next.js).
