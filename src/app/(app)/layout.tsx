import { cookies } from "next/headers";
import Shell from "@/components/Shell";
import { getCtx } from "@/lib/ctx";
import { THEME_COOKIE, normalizeTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [{ org, orgs, user }, jar] = await Promise.all([getCtx(), cookies()]);
  return <Shell org={org} orgs={orgs} email={user.email ?? "pengguna"} theme={normalizeTheme(jar.get(THEME_COOKIE)?.value)}>{children}</Shell>;
}
