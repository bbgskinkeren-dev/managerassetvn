# API publik v1 dan webhook (Fase 3C)

## Kunci API
Admin buat di **Pengaturan > API dan webhook**. Format `amk_...` (47 karakter). Tampil SEKALI. Server simpan hash saja. Satu kunci = baca SEMUA data satu organisasi (termasuk harga dan kontak personel). Cabut kapan saja; efek langsung. Maks 20 kunci aktif.

```
curl -H "Authorization: Bearer amk_..." https://<domain>/api/v1/assets?limit=50
```

## Aturan umum
- Hanya `GET` (dan `HEAD`). Metode lain = 405. Belum ada tulis lewat API.
- Respons JSON. Daftar: `{"data":[...],"next_cursor":"<uuid>|null"}`. Satu data: `{"data":{...}}`. Galat: `{"error":{"code","message"}}`.
- Halaman: `limit` 1-200 (standar 50), `cursor` = `next_cursor` halaman sebelumnya. Urut tetap menurut `id` (bukan nomor aset).
- Kode: 200, 400 `bad_request`, 401 `unauthorized`, 404 `not_found`, 405, 500, 503 (server belum diset).
- Tanpa pembatas laju (rate limit) di aplikasi. Jaga jumlah panggilan; Vercel punya perlindungan dasar sendiri.
- Tanpa CORS: panggil dari server, bukan dari browser.

## Alamat
| Alamat | Isi | Filter |
|---|---|---|
| `/api/v1/me` | organisasi + kunci | - |
| `/api/v1/assets` | daftar aset | `q`, `type_id`, `location_id`, `status_id`, `checked_out=true/false`, `disposed=false(standar)/true/any`, `updated_since=ISO8601` |
| `/api/v1/assets/{id atau nomor}` | satu aset | - |
| `/api/v1/assets/{id atau nomor}/history` | riwayat (terbaru dulu) | `limit` maks 200 |
| `/api/v1/personnel` | personel | `q`, `email` |
| `/api/v1/vendors` | vendor | `q` |
| `/api/v1/asset_types`, `/locations`, `/custom_fields` | data master | - |

Aset terhapus tidak pernah muncul. Aset dilepas hanya bila `disposed=true|any`. `custom` = nilai field kustom berkunci UUID field (lihat `/custom_fields`).

## Webhook
Admin tambah endpoint (URL **https** publik) dan pilih peristiwa. Secret `whsec_...` tampil sekali.

Peristiwa: `asset.created`, `asset.deleted`, `asset.checked_out`, `asset.checked_in`, `asset.audited`, `asset.location_changed`, `asset.status_changed`, `asset.disposed`, `asset.reinstated`, `service.created`, `service.completed`. Tombol "Kirim uji" mengirim `webhook.test`.

Permintaan: `POST`, JSON:
```json
{"id":"<uuid peristiwa>","type":"asset.checked_out","created_at":"2026-12-19T03:00:00.000Z","org_id":"<uuid>",
 "data":{"asset":{"id":"..","asset_number":"AST-00001","name":".."},"personnel":{"id":"..","personnel_number":"P-00001","name":".."},"due_on":"2026-12-30","actor":"..","occurred_at":".."}}
```
Header: `X-AssetManager-Event`, `X-AssetManager-Delivery` (id pengiriman), `X-AssetManager-Signature: t=<detik unix>,v1=<hex>`.

Verifikasi: `v1 = HMAC_SHA256(secret, "<t>.<badan mentah>")` heksa. Tolak bila `t` selisih > 5 menit. Bandingkan dengan perbandingan waktu-tetap. Contoh Node:
```js
const crypto = require("node:crypto");
function ok(secret, header, rawBody) {
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header || ""); if (!m) return false;
  if (Math.abs(Date.now() / 1000 - Number(m[1])) > 300) return false;
  const want = crypto.createHmac("sha256", secret).update(m[1] + "." + rawBody).digest();
  return crypto.timingSafeEqual(want, Buffer.from(m[2], "hex"));
}
```
Balas 2xx cepat (< 10 dtk). Yang lain = gagal. Redirect tidak diikuti.

Jaminan: **minimal satu kali** (bisa ganda; dedup pakai `id`). Urutan tidak dijamin. Percobaan ulang: +1 mnt, +5 mnt, +30 mnt, +2 jam, +12 jam, lalu gagal permanen (admin bisa "Kirim ulang"). 10 gagal permanen berturut-turut = endpoint dimatikan otomatis. Riwayat terkirim disimpan 14 hari, gagal 30 hari.

Keamanan: URL harus https, bukan IP/host internal; alamat tujuan dicek saat koneksi (anti-SSRF). Pengiriman dijalankan oleh `/api/cron/webhooks` (cron Vercel, sekali sehari di Hobby) atau tombol "Jalankan antrean sekarang". Untuk hampir real-time: paket Pro (`* * * * *`) atau pemanggil luar `curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/webhooks` tiap menit.
