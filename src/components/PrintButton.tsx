"use client";
export default function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="btn-navy">Cetak / simpan PDF</button>;
}
