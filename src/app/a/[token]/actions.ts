"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const MSG: Record<string, string> = { pin: "PIN salah.", locked: "Terkunci: 5 kali salah PIN. TTD di kertas.", signed: "Sudah ditandatangani." };
export async function signBa(token: string, history: string, pin: string, signature: string): Promise<string> {
  const s = await createClient();
  const { data, error } = await s.rpc("public_sign", { p_token: token, p_history: history, p_pin: pin.trim(), p_signature: signature });
  if (!error && data === "ok") { revalidatePath(`/a/${token}`); return ""; }
  return MSG[data as string] ?? "Gagal menyimpan, coba lagi.";
}
