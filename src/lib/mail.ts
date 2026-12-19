// Kirim email lewat Resend (HTTP). Hanya di server. Env: RESEND_API_KEY, MAIL_FROM (mis. "Asset Manager <noreply@domain-anda.id>").
export const mailConfigured = () => !!process.env.RESEND_API_KEY && !!process.env.MAIL_FROM;

export async function sendMail(m: { to: string; subject: string; text: string; html: string; replyTo?: string | null }): Promise<{ ok: true } | { ok: false; error: string }> {
  const key = process.env.RESEND_API_KEY, from = process.env.MAIL_FROM;
  if (!key || !from) return { ok: false, error: "RESEND_API_KEY / MAIL_FROM belum diisi." };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [m.to], subject: m.subject, text: m.text, html: m.html, ...(m.replyTo ? { reply_to: m.replyTo } : {}) }),
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) return { ok: true };
    let detail = ""; try { const j: any = await res.json(); detail = String(j?.message ?? j?.error ?? ""); } catch { /* bukan JSON */ }
    return { ok: false, error: `Resend ${res.status}${detail ? ": " + detail.slice(0, 200) : ""}` };
  } catch (e: any) {
    return { ok: false, error: e?.name === "TimeoutError" ? "Resend timeout." : String(e?.message ?? e).slice(0, 200) };
  }
}
