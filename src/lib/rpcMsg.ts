// Murni.
/** Pesan error RPC (teks lama di DB) -> istilah tampilan: dipinjam = dipakai, check-in/out = pengembalian/serah terima. */
export const rpcMsg = (m: string): string =>
  m.replace(/personel/g, "karyawan").replace(/dipinjam/gi, "dipakai").replace(/check-in dulu/gi, "lakukan pengembalian dulu").replace(/check-out/gi, "serah terima").replace(/check-in/gi, "pengembalian");
