import { Zap } from "lucide-react";
import { Flash, Field } from "@/components/ui";
import { signIn, signUp } from "./actions";

export default async function Login({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-[920px] bg-brand-shell rounded-shell p-4 sm:p-6 shadow-shell border border-white/60 grid md:grid-cols-2 gap-5">
        <div className="relative overflow-hidden rounded-bento p-7 text-white bg-gradient-to-b from-brand-navy via-brand-navy to-brand-teal min-h-[280px] flex flex-col justify-between">
          <div className="absolute -top-10 -right-10 w-44 h-44 rounded-full border-[18px] border-brand-lime opacity-90 pointer-events-none" />
          <div className="w-[46px] h-[46px] rounded-full bg-white/10 flex items-center justify-center"><Zap className="w-5 h-5 text-brand-lime fill-brand-lime" /></div>
          <div className="relative">
            <h1 className="text-3xl font-extrabold leading-tight">Semua aset perusahaan,<br />satu tempat.</h1>
            <p className="text-sm text-slate-200 mt-2">Catat, pinjamkan, audit, dan susutkan aset. Banyak perusahaan, data terpisah penuh.</p>
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <Flash sp={sp} />
          <form action={signIn} className="card space-y-3">
            <h2 className="text-base font-bold">Masuk</h2>
            <Field label="Email"><input name="email" type="email" required autoComplete="email" className="input" /></Field>
            <Field label="Kata sandi"><input name="password" type="password" required autoComplete="current-password" className="input" /></Field>
            <button className="btn-navy w-full">Masuk</button>
          </form>
          <details className="card">
            <summary className="text-base font-bold cursor-pointer">Buat akun baru</summary>
            <form action={signUp} className="space-y-3 mt-3">
              <Field label="Nama lengkap"><input name="full_name" required className="input" /></Field>
              <Field label="Email"><input name="email" type="email" required autoComplete="email" className="input" /></Field>
              <Field label="Kata sandi" hint="Minimal 8 karakter"><input name="password" type="password" minLength={8} required autoComplete="new-password" className="input" /></Field>
              <button className="btn-lime w-full">Daftar</button>
            </form>
          </details>
        </div>
      </div>
    </div>
  );
}
