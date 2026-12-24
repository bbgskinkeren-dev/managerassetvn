"use client";
import { useRef, useState } from "react";

/** Preview Berita Acara dalam pop up. Esc, tombol Tutup, atau klik latar untuk menutup. */
export default function BaPreview({ href }: { href: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (<>
    <button type="button" className="btn-ghost" onClick={() => { setOpen(true); ref.current?.showModal(); }}>Preview</button>
    <dialog ref={ref} aria-label="Preview Berita Acara" onClose={() => setOpen(false)} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}
      className="w-[min(900px,95vw)] max-w-none p-0 rounded-2xl backdrop:bg-black/60">
      {open && (
        <div className="p-3">
          <div className="flex justify-between items-center gap-2 mb-2"><h2 className="font-bold text-brand-navy">Preview Berita Acara</h2>
            <div className="flex gap-2"><a className="btn-navy" href={href} target="_blank">PDF</a><button type="button" className="btn-ghost" onClick={() => ref.current?.close()}>Tutup</button></div></div>
          <iframe title="Berita Acara" src={href} className="w-full h-[75vh] bg-white border border-slate-200 rounded-xl" />
        </div>)}
    </dialog>
  </>);
}
