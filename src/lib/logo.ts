// Logo organisasi: murni. Hanya PNG/JPG/WebP (SVG ditolak: risiko XSS), maks 1 MB.
import { AttachError, extOf, mimeFor, safeName, sniffOk } from "./attach.ts";
export const LOGO_MAX = 1024 * 1024;
const OK = ["png", "jpg", "jpeg", "webp"];
export function checkLogo(name: string, size: number, head: Uint8Array): { name: string; mime: string } {
  if (!(size > 0)) throw new AttachError("File kosong.");
  if (size > LOGO_MAX) throw new AttachError("Logo maksimal 1 MB.");
  const n = safeName(name), e = extOf(n);
  if (!OK.includes(e)) throw new AttachError("Logo harus PNG, JPG, atau WebP.");
  if (!sniffOk(n, head)) throw new AttachError("Isi file tidak cocok dengan ekstensinya.");
  return { name: n, mime: mimeFor(n)! };
}
export const logoPath = (orgId: string, uuid: string, name: string) => `${orgId}/logo/${uuid}-${name}`;
