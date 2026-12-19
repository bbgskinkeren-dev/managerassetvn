"use client";
import { useRef, useState } from "react";
import { uploadAttachment } from "@/app/(app)/attachments/actions";

const MAX = 4 * 1024 * 1024;

/** Foto besar dari HP diperkecil di browser (maks 1600 px, JPEG) supaya muat batas 4 MB. */
async function shrink(f: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || (f.size <= 1.5 * 1024 * 1024)) return f;
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    if (!blob || blob.size >= f.size) return f;
    return new File([blob], f.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch { return f; }
}

export default function UploadForm({ recordType, recordId, back }: { recordType: string; recordId: string; back: string }) {
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setMsg(null);
    const fd = new FormData(e.currentTarget); const f = fd.get("file");
    if (!(f instanceof File) || !f.size) { setMsg("Pilih file dulu."); return; }
    setBusy(true);
    const small = await shrink(f);
    if (small.size > MAX) { setBusy(false); setMsg("File terlalu besar (maks 4 MB)."); return; }
    fd.set("file", small);
    await uploadAttachment(fd); // server action me-redirect dengan ?ok / ?err
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2 mt-3">
      <input type="hidden" name="record_type" value={recordType} />
      <input type="hidden" name="record_id" value={recordId} />
      <input type="hidden" name="back" value={back} />
      <input ref={ref} type="file" name="file" required accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv" className="text-xs max-w-full" />
      <button className="btn-lime h-9" disabled={busy}>{busy ? "Mengunggah..." : "Unggah"}</button>
      {msg && <span role="alert" className="text-xs font-semibold text-rose-700">{msg}</span>}
    </form>
  );
}
